import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createApp } from './app.js';
import { componentesBaseProduto, entradaBaseServico, montarResumoNota, valoresProduto, valoresServico } from './nota.js';
import { calculoSchema, type ItemProduto, type ItemServico } from './schemas/calculo.js';

const operacao = (tipoDocumento: string, itens: unknown[], data = '2026-12-10') => ({
  tipoDocumento,
  uf: 'RS',
  municipio: 4314902,
  dhFatoGerador: `${data}T10:00:00-03:00`,
  itens
});

const produto = (extra: Record<string, unknown> = {}) => ({
  ncm: '84713012', cst: '000', cClassTrib: '000001', quantidade: 1, unidade: 'UN', valorUnitario: 260, ...extra
});
const servico = (extra: Record<string, unknown> = {}) => ({
  nbs: '122011200', cst: '200', cClassTrib: '200028', valorServico: 1200, ...extra
});

const caminhosComErro = (body: unknown) => {
  const resultado = calculoSchema.safeParse(body);
  assert.equal(resultado.success, false, 'deveria ser rejeitado');
  return resultado.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

test('produto: valor do item, ICMS por alíquota e PIS/Cofins sem o ICMS na base', () => {
  const item = produto({ quantidade: 2, valorUnitario: 130, icms: { aliquota: 18 }, pis: { aliquota: 1.65 }, cofins: { aliquota: 7.6 } });
  const v = valoresProduto(item as ItemProduto);
  assert.equal(v.vProd.toFixed(2), '260.00');
  assert.equal(v.vICMS.toFixed(2), '46.80'); // 260 × 18%
  assert.equal(v.vPIS.toFixed(2), '3.52'); // (260 − 46,80) × 1,65%
  assert.equal(v.vCOFINS.toFixed(2), '16.20'); // (260 − 46,80) × 7,6%
  assert.deepEqual(componentesBaseProduto(v), { vProd: 260, vICMS: 46.8, vPIS: 3.52, vCOFINS: 16.2 });
});

test('produto: tributo informado em valor é usado como está e o item é arredondado em 2 casas', () => {
  const v = valoresProduto(produto({ quantidade: 3, valorUnitario: 3.335, icms: { valor: 1.23 } }) as ItemProduto);
  assert.equal(v.vProd.toFixed(2), '10.01'); // 10,005 → 10,01
  assert.equal(v.vICMS.toFixed(2), '1.23');
});

test('serviço: ISS, PIS e Cofins sobre serviço − desconto e entrada da base NFS-e', () => {
  const v = valoresServico(servico({ desconto: 200, iss: { aliquota: 2 }, pis: { aliquota: 0.65 }, cofins: { aliquota: 3 } }) as ItemServico);
  assert.equal(v.vISS.toFixed(2), '20.00');
  assert.equal(v.vPIS.toFixed(2), '6.50');
  assert.equal(v.vCOFINS.toFixed(2), '30.00');
  assert.deepEqual(entradaBaseServico(2026, v), {
    anoFatoGerador: 2026, opSimpNac: 1, situacao: 'comum',
    vServ: 1200, vDescIncond: 200, vISSQN: 20, vPIS: 6.5, vCOFINS: 30
  });
});

test('trava: item de serviço não entra na nota de produto e vice-versa', () => {
  const naNfe = caminhosComErro(operacao('NFE', [servico()])).join('\n');
  assert.match(naNfe, /itens\.0\.nbs: nbs é de serviço: use tipoDocumento NFSE/);
  assert.match(naNfe, /itens\.0\.valorServico: valorServico é de serviço/);

  const naNfse = caminhosComErro(operacao('NFSE', [produto({ frete: 10 })])).join('\n');
  assert.match(naNfse, /itens\.0\.ncm: ncm é de produto: use tipoDocumento NFE/);
  assert.match(naNfse, /itens\.0\.quantidade: quantidade é de produto/);
  assert.match(naNfse, /itens\.0\.frete: frete é de produto/);
});

test('trava: tipoDocumento é obrigatório e a base de cálculo nunca é informada', () => {
  const { tipoDocumento: _tipo, ...semTipo } = operacao('NFE', [produto()]);
  assert.match(caminhosComErro(semTipo).join('\n'), /tipoDocumento deve ser NFE \(produtos\) ou NFSE \(serviços\)/);
  assert.match(caminhosComErro(operacao('NFE', [produto({ baseCalculo: 100 })])).join('\n'), /itens\.0\.baseCalculo/);
  assert.match(caminhosComErro(operacao('NFSE', [servico({ gComponentesBC: {} })])).join('\n'), /itens\.0\.gComponentesBC/);
});

test('produto exige NCM, quantidade, unidade e valor unitário', () => {
  const erros = caminhosComErro(operacao('NFE', [{ cst: '000', cClassTrib: '000001' }])).join('\n');
  for (const campo of ['ncm', 'quantidade', 'unidade', 'valorUnitario']) {
    assert.match(erros, new RegExp(`itens\\.0\\.${campo}`));
  }
});

test('regras por ano: PIS/Cofins até 2026, ICMS/ISS até 2032', () => {
  const nominais = { aliquotasNominais: { cbs: 8.8, ibsEstadual: 0.1, ibsMunicipal: 0.1 } };
  const em2027 = caminhosComErro(operacao('NFE', [produto({ ...nominais, pis: { aliquota: 1.65 }, icms: { aliquota: 18 } })], '2027-03-10'));
  assert.deepEqual(em2027, ['itens.0.pis: pis não existe a partir de 2027 (substituído pela CBS).']);

  const em2033 = caminhosComErro(operacao('NFSE', [servico({ ...nominais, iss: { aliquota: 5 } })], '2033-01-10'));
  assert.deepEqual(em2033, ['itens.0.iss: iss não existe a partir de 2033 (substituído pelo IBS).']);
});

test('rejeita tributo com alíquota e valor ao mesmo tempo, e desconto maior que o item', () => {
  assert.match(caminhosComErro(operacao('NFE', [produto({ icms: { aliquota: 18, valor: 46.8 } })])).join('\n'), /itens\.0\.icms: informe aliquota ou valor/);
  assert.match(caminhosComErro(operacao('NFE', [produto({ desconto: 300 })])).join('\n'), /itens\.0\.desconto/);
  assert.match(caminhosComErro(operacao('NFSE', [servico({ desconto: 1300 })])).join('\n'), /itens\.0\.desconto/);
});

test('resumo da NF-e: valor da nota soma ST, IPI, frete, seguro e outras; não soma CBS/IBS nem ICMS', () => {
  const item = produto({ quantidade: 2, valorUnitario: 130, frete: 10, seguro: 5, outrasDespesas: 2, desconto: 7,
    ipi: 13, icmsSt: 20, icms: { aliquota: 18 } }) as ItemProduto;
  const valores = valoresProduto(item);
  const resposta = {
    objetos: [{ nObj: 1, estadoItem: 'CALCULADO', tribCalc: { IBSCBS: { gIBSCBS: {
      vBC: '213.94', gIBSUF: { vIBSUF: '0.21' }, gIBSMun: { vIBSMun: '0.00' }, vIBS: '0.21', gCBS: { vCBS: '1.93' }
    } } } }],
    total: { tribCalc: { IBSCBSTot: {
      vBCIBSCBS: '213.94', gIBS: { gIBSUF: { vIBSUF: '0.21' }, gIBSMun: { vIBSMun: '0.00' }, vIBS: '0.21' }, gCBS: { vCBS: '1.93' }
    } } }
  };

  const resumo = montarResumoNota('NFE', [{ tipo: 'NFE', numero: 1, item, valores }], resposta);

  assert.deepEqual(resumo.totais, {
    valorProdutos: '260.00',
    desconto: '7.00',
    frete: '10.00',
    seguro: '5.00',
    outrasDespesas: '2.00',
    ipi: '13.00',
    icmsSt: '20.00',
    valorNota: '303.00', // 260 − 7 + 20 + 10 + 5 + 2 + 13
    icms: '48.60', // (260 + 10 + 5 + 2 − 7) × 18%
    pis: '0.00',
    cofins: '0.00',
    baseCalculo: '213.94',
    cbs: '1.93',
    ibsUF: '0.21',
    ibsMun: '0.00',
    ibs: '0.21',
    is: '0.00',
    totalCbsIbsIs: '2.14'
  });
  assert.equal(resumo.itens[0].baseCalculo, '213.94');
  assert.equal(resumo.itensComErro, 0);
});

test('resumo da NFS-e: valor da nota = serviços − desconto; item com erro fica sem tributos', () => {
  const itens = [servico({ desconto: 200, iss: { aliquota: 2 } }), servico({ valorServico: 50 })].map((item, index) => ({
    tipo: 'NFSE' as const, numero: index + 1, item: item as ItemServico, valores: valoresServico(item as ItemServico)
  }));
  const resposta = {
    objetos: [
      { nObj: 1, estadoItem: 'CALCULADO', tribCalc: { IBSCBS: { gIBSCBS: {
        vBC: '980.00', gIBSUF: { vIBSUF: '0.39' }, gIBSMun: { vIBSMun: '0.00' }, vIBS: '0.39', gCBS: { vCBS: '3.53' }
      } } } },
      { nObj: 2, estadoItem: 'INCONSISTENCIA_ENTRADA', erros: [{ code: 'REG-029' }] }
    ],
    total: { tribCalc: { IBSCBSTot: {
      vBCIBSCBS: '980.00', gIBS: { gIBSUF: { vIBSUF: '0.39' }, gIBSMun: { vIBSMun: '0.00' }, vIBS: '0.39' }, gCBS: { vCBS: '3.53' }
    } } }
  };

  const resumo = montarResumoNota('NFSE', itens, resposta);

  assert.equal(resumo.totais.valorNota, '1050.00'); // 1200 − 200 + 50
  assert.equal((resumo.totais as Record<string, string>).valorServicos, '1250.00');
  assert.equal((resumo.totais as Record<string, string>).iss, '20.00');
  assert.equal(resumo.totais.totalCbsIbsIs, '3.92');
  assert.equal(resumo.itens[1].tributos, null);
  assert.deepEqual(resumo.itens[1].erros, [{ code: 'REG-029' }]);
  assert.equal(resumo.itensComErro, 1);
});

test('NFS-e via HTTP: busca a base na Receita e envia tpDoc 91 com baseCalculo', async () => {
  const chamadas: Array<{ url: string; body: Record<string, unknown> }> = [];
  const app = createApp({
    rtcApiUrl: 'http://rtc.test/api/calculadora',
    frontendOrigin: 'http://localhost:3000',
    fetchImplementation: async (input, init) => {
      const url = String(input);
      chamadas.push({ url, body: JSON.parse(String(init?.body)) });
      if (url.endsWith('/base-calculo/base-calculo-unificada-nfse')) {
        return Response.json({ avisos: [], baseRG: 1132.2, baseSN: null, erros: [] });
      }
      return Response.json({ objetos: [{ nObj: 1, estadoItem: 'CALCULADO' }], total: { tribCalc: {} } });
    }
  });
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert(address && typeof address !== 'string');

  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/calculo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(operacao('NFSE', [servico({ descricao: 'Mensalidade', iss: { valor: 24 }, pis: { valor: 7.8 }, cofins: { valor: 36 } })]))
    });
    assert.equal(response.status, 200);
    const corpo = await response.json() as { resumoNota: { tipoDocumento: string } };
    assert.equal(corpo.resumoNota.tipoDocumento, 'NFSE');

    assert.equal(chamadas.length, 2);
    assert.deepEqual(chamadas[0].body, {
      anoFatoGerador: 2026, opSimpNac: 1, situacao: 'comum',
      vServ: 1200, vDescIncond: 0, vISSQN: 24, vPIS: 7.8, vCOFINS: 36
    });
    assert.equal(chamadas[1].body.tpDoc, 91);
    assert.deepEqual(chamadas[1].body.itens, [{
      nbs: '122011200', cst: '200', cClassTrib: '200028', numero: 1, baseCalculo: 1132.2
    }]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
