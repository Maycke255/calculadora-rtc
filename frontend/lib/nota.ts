import type { TipoDocumento } from './api';
import { lerNumero } from './formato';

/**
 * Modelo do formulário de cada aba. Os campos são texto (como digitados) e
 * viram números só na hora de montar o envio ao backend.
 */

export interface ItemProdutoForm {
  id: string;
  descricao: string;
  ncm: string;
  cst: string;
  cClassTrib: string;
  quantidade: string;
  unidade: string;
  valorUnitario: string;
  desconto: string;
  frete: string;
  seguro: string;
  outrasDespesas: string;
  ipi: string;
  icmsSt: string;
  icms: string;
  pis: string;
  cofins: string;
}

export interface ItemServicoForm {
  id: string;
  descricao: string;
  nbs: string;
  cst: string;
  cClassTrib: string;
  valorServico: string;
  desconto: string;
  iss: string;
  pis: string;
  cofins: string;
}

export interface Operacao {
  uf: string;
  municipio: string;
  data: string;
  cbs: string;
  ibsEstadual: string;
  ibsMunicipal: string;
}

let proximoId = 1;
const novoId = () => `item-${proximoId++}`;

export const novoProduto = (): ItemProdutoForm => ({
  id: novoId(), descricao: '', ncm: '', cst: '', cClassTrib: '', quantidade: '', unidade: 'UN',
  valorUnitario: '', desconto: '', frete: '', seguro: '', outrasDespesas: '', ipi: '', icmsSt: '',
  icms: '', pis: '', cofins: ''
});

export const novoServico = (): ItemServicoForm => ({
  id: novoId(), descricao: '', nbs: '', cst: '', cClassTrib: '', valorServico: '', desconto: '',
  iss: '', pis: '', cofins: ''
});

export const anoDe = (data: string) => Number(data.slice(0, 4));

/** Regras da transição: PIS/Cofins até 2026, ICMS/ISS até 2032, alíquotas nominais a partir de 2027. */
export const regrasDoAno = (ano: number) => ({
  exigeAliquotasNominais: ano >= 2027,
  temPisCofins: ano <= 2026,
  temIcmsIss: ano <= 2032
});

export const somenteDigitos = (texto: string) => texto.replace(/\D/g, '');

type Erros = string[];

function validarNumero(erros: Erros, rotulo: string, texto: string, opcoes: { obrigatorio?: boolean; positivo?: boolean; max?: number } = {}) {
  const valor = lerNumero(texto);
  if (valor === undefined) {
    if (opcoes.obrigatorio) erros.push(`${rotulo} é obrigatório.`);
    return;
  }
  if (Number.isNaN(valor)) erros.push(`${rotulo} não é um número válido.`);
  else if (opcoes.positivo && valor <= 0) erros.push(`${rotulo} deve ser maior que zero.`);
  else if (opcoes.max !== undefined && valor > opcoes.max) erros.push(`${rotulo} deve ser no máximo ${opcoes.max}.`);
}

export function validarOperacao(operacao: Operacao): Erros {
  const erros: Erros = [];
  if (!operacao.uf) erros.push('Escolha a UF.');
  if (!operacao.municipio) erros.push('Escolha o município.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(operacao.data)) erros.push('Informe a data do fato gerador.');
  if (regrasDoAno(anoDe(operacao.data)).exigeAliquotasNominais) {
    validarNumero(erros, 'Alíquota CBS', operacao.cbs, { obrigatorio: true, max: 100 });
    validarNumero(erros, 'Alíquota IBS estadual', operacao.ibsEstadual, { obrigatorio: true, max: 100 });
    validarNumero(erros, 'Alíquota IBS municipal', operacao.ibsMunicipal, { obrigatorio: true, max: 100 });
  }
  return erros;
}

export function validarProduto(item: ItemProdutoForm, ano: number): Erros {
  const erros: Erros = [];
  const regras = regrasDoAno(ano);
  if (!/^\d{8}$/.test(item.ncm)) erros.push('NCM deve ter 8 dígitos.');
  if (!item.cst) erros.push('Escolha o CST.');
  if (!item.cClassTrib) erros.push('Escolha a classificação tributária.');
  validarNumero(erros, 'Quantidade', item.quantidade, { obrigatorio: true, positivo: true });
  if (!item.unidade.trim()) erros.push('Unidade é obrigatória.');
  validarNumero(erros, 'Valor unitário', item.valorUnitario, { obrigatorio: true, positivo: true });
  for (const [rotulo, texto] of [['Desconto', item.desconto], ['Frete', item.frete], ['Seguro', item.seguro],
    ['Outras despesas', item.outrasDespesas], ['IPI', item.ipi]] as const) {
    validarNumero(erros, rotulo, texto);
  }
  if (regras.temIcmsIss) {
    validarNumero(erros, 'ICMS-ST', item.icmsSt);
    validarNumero(erros, 'Alíquota ICMS', item.icms, { max: 100 });
  }
  if (regras.temPisCofins) {
    validarNumero(erros, 'Alíquota PIS', item.pis, { max: 100 });
    validarNumero(erros, 'Alíquota Cofins', item.cofins, { max: 100 });
  }
  return erros;
}

export function validarServico(item: ItemServicoForm, ano: number): Erros {
  const erros: Erros = [];
  const regras = regrasDoAno(ano);
  if (!/^\d{9}$/.test(item.nbs)) erros.push('NBS deve ter 9 dígitos.');
  if (!item.cst) erros.push('Escolha o CST.');
  if (!item.cClassTrib) erros.push('Escolha a classificação tributária.');
  validarNumero(erros, 'Valor do serviço', item.valorServico, { obrigatorio: true, positivo: true });
  validarNumero(erros, 'Desconto', item.desconto);
  if (regras.temIcmsIss) validarNumero(erros, 'Alíquota ISS', item.iss, { max: 100 });
  if (regras.temPisCofins) {
    validarNumero(erros, 'Alíquota PIS', item.pis, { max: 100 });
    validarNumero(erros, 'Alíquota Cofins', item.cofins, { max: 100 });
  }
  return erros;
}

const opcional = (texto: string) => lerNumero(texto);
const aliquota = (texto: string) => {
  const valor = lerNumero(texto);
  return valor === undefined ? undefined : { aliquota: valor };
};

/** Monta o corpo de POST /calculo. Campos vazios ou fora da vigência não são enviados. */
export function montarPayload(
  tipo: TipoDocumento,
  operacao: Operacao,
  itens: ItemProdutoForm[] | ItemServicoForm[]
) {
  const ano = anoDe(operacao.data);
  const regras = regrasDoAno(ano);
  const aliquotasNominais = regras.exigeAliquotasNominais
    ? { cbs: lerNumero(operacao.cbs), ibsEstadual: lerNumero(operacao.ibsEstadual), ibsMunicipal: lerNumero(operacao.ibsMunicipal) }
    : undefined;

  const comum = (item: ItemProdutoForm | ItemServicoForm, numero: number) => ({
    numero,
    descricao: item.descricao.trim() || undefined,
    cst: item.cst,
    cClassTrib: item.cClassTrib,
    aliquotasNominais
  });

  const itensPayload = tipo === 'NFE'
    ? (itens as ItemProdutoForm[]).map((item, index) => ({
        ...comum(item, index + 1),
        ncm: item.ncm,
        quantidade: lerNumero(item.quantidade),
        unidade: item.unidade.trim().toUpperCase(),
        valorUnitario: lerNumero(item.valorUnitario),
        desconto: opcional(item.desconto),
        frete: opcional(item.frete),
        seguro: opcional(item.seguro),
        outrasDespesas: opcional(item.outrasDespesas),
        ipi: opcional(item.ipi),
        icmsSt: regras.temIcmsIss ? opcional(item.icmsSt) : undefined,
        icms: regras.temIcmsIss ? aliquota(item.icms) : undefined,
        pis: regras.temPisCofins ? aliquota(item.pis) : undefined,
        cofins: regras.temPisCofins ? aliquota(item.cofins) : undefined
      }))
    : (itens as ItemServicoForm[]).map((item, index) => ({
        ...comum(item, index + 1),
        nbs: item.nbs,
        valorServico: lerNumero(item.valorServico),
        desconto: opcional(item.desconto),
        iss: regras.temIcmsIss ? aliquota(item.iss) : undefined,
        pis: regras.temPisCofins ? aliquota(item.pis) : undefined,
        cofins: regras.temPisCofins ? aliquota(item.cofins) : undefined
      }));

  return {
    tipoDocumento: tipo,
    uf: operacao.uf,
    municipio: Number(operacao.municipio),
    dhFatoGerador: `${operacao.data}T12:00:00-03:00`,
    itens: itensPayload
  };
}
