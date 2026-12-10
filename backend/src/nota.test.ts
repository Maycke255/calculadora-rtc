import assert from 'node:assert/strict';
import { test } from 'node:test';
import { montarResumoNota, prepararItens } from './nota.js';
import { calculoSchema } from './schemas/calculo.js';

const operacao = (itens: unknown[]) => ({
  uf: 'RS',
  municipio: 4314902,
  dhFatoGerador: '2026-12-09T10:00:00-03:00',
  itens
});

const item = (extra: Record<string, unknown>) => ({ ncm: '84713012', cst: '000', cClassTrib: '000001', ...extra });

test('calcula valor do item e base de cálculo a partir de quantidade e valor unitário', () => {
  const parsed = calculoSchema.parse(operacao([
    item({ descricao: 'Notebook', quantidade: 3, valorUnitario: 1250, unidade: 'UN' }),
    item({ quantidade: 2.5, valorUnitario: 0.1, frete: 10, seguro: 1.5, outrasDespesas: 2, desconto: 3.25 })
  ]));
  const { rtcItens, valores } = prepararItens(parsed.itens);

  // Para a Receita vai só a base de cálculo; os campos comerciais ficam no backend.
  assert.deepEqual(rtcItens[0], { ncm: '84713012', cst: '000', cClassTrib: '000001', quantidade: 3, unidade: 'UN', numero: 1, baseCalculo: 3750 });
  assert.equal(rtcItens[1].baseCalculo, 10.5); // 0.25 + 10 + 1.5 + 2 − 3.25
  assert.equal(valores[0].valorProdutos, '3750.00');
  assert.equal(valores[1].valorProdutos, '0.25'); // sem erro de ponto flutuante
  assert.equal(valores[1].baseCalculo, '10.50');
});

test('arredonda o valor do item em 2 casas', () => {
  const parsed = calculoSchema.parse(operacao([item({ quantidade: 3, valorUnitario: 3.335 })]));
  assert.equal(prepararItens(parsed.itens).valores[0].valorProdutos, '10.01'); // 10.005 → 10.01
});

test('monta o resumo da nota com valores do backend e tributos da Receita', () => {
  const parsed = calculoSchema.parse(operacao([
    item({ descricao: 'Notebook', quantidade: 3, valorUnitario: 1250, frete: 50, desconto: 100 }),
    item({ descricao: 'Arroz', quantidade: 20, valorUnitario: 5 }),
    item({ descricao: 'Item com erro', quantidade: 1, valorUnitario: 10 })
  ]));
  const { valores } = prepararItens(parsed.itens);

  const resposta = {
    objetos: [
      { nObj: 1, estadoItem: 'CALCULADO', tribCalc: { IBSCBS: { gIBSCBS: {
        vBC: '3700.00', gIBSUF: { vIBSUF: '3.70' }, gIBSMun: { vIBSMun: '0.00' }, vIBS: '3.70', gCBS: { vCBS: '33.30' }
      } } } },
      { nObj: 2, estadoItem: 'CALCULADO', tribCalc: { IBSCBS: { gIBSCBS: {
        vBC: '100.00', gIBSUF: { vIBSUF: '0.00' }, gIBSMun: { vIBSMun: '0.00' }, vIBS: '0.00', gCBS: { vCBS: '0.00' }
      } } } },
      { nObj: 3, estadoItem: 'INCONSISTENCIA_ENTRADA', erros: [{ code: 'REG-011' }] }
    ],
    total: { tribCalc: { IBSCBSTot: {
      vBCIBSCBS: '3800.00',
      gIBS: { gIBSUF: { vIBSUF: '3.70' }, gIBSMun: { vIBSMun: '0.00' }, vIBS: '3.70' },
      gCBS: { vCBS: '33.30' }
    } } }
  };

  const resumo = montarResumoNota(valores, resposta);

  assert.equal(resumo.itens[0].descricao, 'Notebook');
  assert.equal(resumo.itens[0].valorProdutos, '3750.00');
  assert.equal(resumo.itens[0].baseCalculo, '3700.00');
  assert.deepEqual(resumo.itens[0].tributos, { cbs: '33.30', ibsUF: '3.70', ibsMun: '0.00', ibs: '3.70', is: '0.00' });
  assert.equal(resumo.itens[0].totalTributos, '37.00');
  assert.equal(resumo.itens[2].tributos, null);
  assert.equal(resumo.itens[2].estadoItem, 'INCONSISTENCIA_ENTRADA');

  assert.deepEqual(resumo.totais, {
    valorProdutos: '3860.00',
    desconto: '100.00',
    frete: '50.00',
    seguro: '0.00',
    outrasDespesas: '0.00',
    valorNota: '3810.00',
    baseCalculo: '3800.00',
    cbs: '33.30',
    ibsUF: '3.70',
    ibsMun: '0.00',
    ibs: '3.70',
    is: '0.00',
    totalTributos: '37.00',
    valorNotaComTributos: '3847.00'
  });
  assert.equal(resumo.itensCalculados, 2);
  assert.equal(resumo.itensComErro, 1);
});

test('mantém compatibilidade com itens que informam só baseCalculo', () => {
  const parsed = calculoSchema.parse(operacao([item({ baseCalculo: 1200 })]));
  const { rtcItens, valores } = prepararItens(parsed.itens);
  assert.equal(rtcItens[0].baseCalculo, 1200);
  assert.equal(valores[0].valorProdutos, '1200.00');
});

test('rejeita combinações inválidas de valores do item', () => {
  const casos: Array<[Record<string, unknown>, string]> = [
    [{ valorUnitario: 10 }, 'itens.0.quantidade'],
    [{ quantidade: 1, valorUnitario: 10, baseCalculo: 10 }, 'itens.0.baseCalculo'],
    [{ quantidade: 1, valorUnitario: 10, desconto: 11 }, 'itens.0.desconto'],
    [{ baseCalculo: 10, frete: 5 }, 'itens.0.frete'],
    [{ quantidade: 1, valorUnitario: 10, desconto: 1.005 }, 'itens.0.desconto']
  ];

  for (const [extra, caminho] of casos) {
    const resultado = calculoSchema.safeParse(operacao([item(extra)]));
    assert.equal(resultado.success, false, JSON.stringify(extra));
    assert.ok(
      resultado.error.issues.some((issue) => issue.path.join('.') === caminho),
      `${JSON.stringify(extra)} deveria apontar erro em ${caminho}`
    );
  }
});
