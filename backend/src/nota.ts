import { Decimal } from 'decimal.js';
import type { CalculoInput, ItemProduto, ItemServico, TributoAtual } from './schemas/calculo.js';

/**
 * Valores comerciais e tributos atuais (ICMS, ISS, PIS, Cofins, IPI, ST) de
 * cada item. São calculados pelo backend; CBS, IBS e IS vêm sempre da Receita.
 */

export type TipoDocumento = CalculoInput['tipoDocumento'];

export const TP_DOC: Record<TipoDocumento, number> = { NFE: 55, NFSE: 91 };

const ZERO = new Decimal(0);
const dec = (value: number | string | undefined | null) =>
  value === undefined || value === null ? ZERO : new Decimal(String(value));
const round2 = (value: Decimal) => value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
const money = (value: Decimal) => value.toFixed(2, Decimal.ROUND_HALF_UP);

/** Valor do tributo: o informado ou alíquota (%) × base, arredondado em 2 casas. */
function valorTributo(tributo: TributoAtual | undefined, base: Decimal): Decimal {
  if (!tributo) return ZERO;
  if (tributo.valor !== undefined) return dec(tributo.valor);
  return round2(base.times(dec(tributo.aliquota)).dividedBy(100));
}

export interface ValoresProduto {
  vProd: Decimal;
  vDesc: Decimal;
  vFrete: Decimal;
  vSeg: Decimal;
  vOutro: Decimal;
  vIPI: Decimal;
  vICMSST: Decimal;
  vICMS: Decimal;
  vPIS: Decimal;
  vCOFINS: Decimal;
}

/**
 * Produto (NF-e):
 * - valor do produto = quantidade × valor unitário (2 casas);
 * - ICMS por alíquota: base = produto + frete + seguro + outras − desconto;
 * - PIS/Cofins por alíquota: mesma base, sem o ICMS (Lei 14.592/2023).
 */
export function valoresProduto(item: ItemProduto): ValoresProduto {
  const vProd = round2(dec(item.quantidade).times(dec(item.valorUnitario)));
  const vDesc = dec(item.desconto);
  const vFrete = dec(item.frete);
  const vSeg = dec(item.seguro);
  const vOutro = dec(item.outrasDespesas);
  const baseOperacao = vProd.plus(vFrete).plus(vSeg).plus(vOutro).minus(vDesc);
  const vICMS = valorTributo(item.icms, baseOperacao);
  const basePisCofins = baseOperacao.minus(vICMS);

  return {
    vProd, vDesc, vFrete, vSeg, vOutro,
    vIPI: dec(item.ipi),
    vICMSST: dec(item.icmsSt),
    vICMS,
    vPIS: valorTributo(item.pis, basePisCofins),
    vCOFINS: valorTributo(item.cofins, basePisCofins)
  };
}

export interface ValoresServico {
  vServ: Decimal;
  vDesc: Decimal;
  vISS: Decimal;
  vPIS: Decimal;
  vCOFINS: Decimal;
}

/** Serviço (NFS-e): ISS, PIS e Cofins por alíquota sobre serviço − desconto incondicional. */
export function valoresServico(item: ItemServico): ValoresServico {
  const vServ = dec(item.valorServico);
  const vDesc = dec(item.desconto);
  const base = vServ.minus(vDesc);
  return {
    vServ,
    vDesc,
    vISS: valorTributo(item.iss, base),
    vPIS: valorTributo(item.pis, base),
    vCOFINS: valorTributo(item.cofins, base)
  };
}

/** Componentes enviados à Receita, que calcula a base de CBS/IBS conforme a lei do ano. */
export function componentesBaseProduto(v: ValoresProduto) {
  const componentes: Record<string, number> = {
    vProd: v.vProd.toNumber(),
    vFrete: v.vFrete.toNumber(),
    vSeg: v.vSeg.toNumber(),
    vOutro: v.vOutro.toNumber(),
    vDesc: v.vDesc.toNumber(),
    vICMS: v.vICMS.toNumber(),
    vPIS: v.vPIS.toNumber(),
    vCOFINS: v.vCOFINS.toNumber()
  };
  return Object.fromEntries(Object.entries(componentes).filter(([chave, valor]) => chave === 'vProd' || valor !== 0));
}

/** Corpo de POST /base-calculo/base-calculo-unificada-nfse (regime regular, operação comum). */
export function entradaBaseServico(ano: number, v: ValoresServico) {
  return {
    anoFatoGerador: ano,
    opSimpNac: 1,
    situacao: 'comum',
    vServ: v.vServ.toNumber(),
    vDescIncond: v.vDesc.toNumber(),
    vISSQN: v.vISS.toNumber(),
    vPIS: v.vPIS.toNumber(),
    vCOFINS: v.vCOFINS.toNumber()
  };
}

// ---------------------------------------------------------------------------
// Resumo da nota

// Formato (parcial) da resposta da observabilidade da Receita.
interface RtcObjeto {
  nObj?: number;
  estadoItem?: string;
  erros?: unknown[];
  tribCalc?: {
    IS?: { vIS?: string };
    IBSCBS?: { gIBSCBS?: {
      vBC?: string;
      gIBSUF?: { vIBSUF?: string };
      gIBSMun?: { vIBSMun?: string };
      vIBS?: string;
      gCBS?: { vCBS?: string };
    } };
  };
}

interface RtcResposta {
  objetos?: RtcObjeto[];
  total?: { tribCalc?: {
    ISTot?: { vIS?: string };
    IBSCBSTot?: {
      vBCIBSCBS?: string;
      gIBS?: { gIBSUF?: { vIBSUF?: string }; gIBSMun?: { vIBSMun?: string }; vIBS?: string };
      gCBS?: { vCBS?: string };
    };
  } };
}

/** Item como entrou na nota, com os valores calculados pelo backend. */
export type ItemNota =
  | { tipo: 'NFE'; numero: number; item: ItemProduto; valores: ValoresProduto }
  | { tipo: 'NFSE'; numero: number; item: ItemServico; valores: ValoresServico };

const CALCULADOS = new Set(['CALCULADO', 'CALCULO_SIMULADO']);

const soma = (valores: Decimal[]) => valores.reduce((total, valor) => total.plus(valor), ZERO);

/**
 * Monta o resumo no formato de nota fiscal. CBS, IBS e IS vêm da Receita sem
 * recálculo; os totais desses tributos vêm do total da Receita, que soma só
 * os itens calculados. CBS, IBS e IS não entram no valor da nota.
 */
export function montarResumoNota(tipo: TipoDocumento, itensNota: ItemNota[], resposta: unknown) {
  const rtc = (resposta ?? {}) as RtcResposta;
  const objetos = new Map((rtc.objetos ?? []).map((objeto) => [objeto.nObj, objeto]));

  const itens = itensNota.map((itemNota) => {
    const objeto = objetos.get(itemNota.numero);
    const estadoItem = objeto?.estadoItem ?? null;
    const calculado = estadoItem !== null && CALCULADOS.has(estadoItem);
    const g = objeto?.tribCalc?.IBSCBS?.gIBSCBS;

    const tributos = calculado
      ? {
          cbs: money(dec(g?.gCBS?.vCBS)),
          ibsUF: money(dec(g?.gIBSUF?.vIBSUF)),
          ibsMun: money(dec(g?.gIBSMun?.vIBSMun)),
          ibs: money(dec(g?.vIBS)),
          is: money(dec(objeto?.tribCalc?.IS?.vIS))
        }
      : null;

    const comum = {
      numero: itemNota.numero,
      descricao: itemNota.item.descricao ?? null,
      cst: itemNota.item.cst,
      cClassTrib: itemNota.item.cClassTrib
    };

    const valores = itemNota.tipo === 'NFE'
      ? {
          ncm: itemNota.item.ncm,
          quantidade: itemNota.item.quantidade,
          unidade: itemNota.item.unidade,
          valorUnitario: itemNota.item.valorUnitario,
          valorProduto: money(itemNota.valores.vProd),
          desconto: money(itemNota.valores.vDesc),
          frete: money(itemNota.valores.vFrete),
          seguro: money(itemNota.valores.vSeg),
          outrasDespesas: money(itemNota.valores.vOutro),
          ipi: money(itemNota.valores.vIPI),
          icmsSt: money(itemNota.valores.vICMSST),
          icms: money(itemNota.valores.vICMS),
          pis: money(itemNota.valores.vPIS),
          cofins: money(itemNota.valores.vCOFINS)
        }
      : {
          nbs: itemNota.item.nbs,
          valorServico: money(itemNota.valores.vServ),
          desconto: money(itemNota.valores.vDesc),
          iss: money(itemNota.valores.vISS),
          pis: money(itemNota.valores.vPIS),
          cofins: money(itemNota.valores.vCOFINS)
        };

    return {
      ...comum,
      ...valores,
      baseCalculo: g?.vBC ?? null,
      estadoItem,
      erros: objeto?.erros ?? [],
      tributos,
      totalCbsIbsIs: tributos ? money(dec(tributos.cbs).plus(dec(tributos.ibs)).plus(dec(tributos.is))) : null
    };
  });

  const tot = rtc.total?.tribCalc;
  const cbs = dec(tot?.IBSCBSTot?.gCBS?.vCBS);
  const ibs = dec(tot?.IBSCBSTot?.gIBS?.vIBS);
  const is = dec(tot?.ISTot?.vIS);
  const reforma = {
    baseCalculo: money(dec(tot?.IBSCBSTot?.vBCIBSCBS)),
    cbs: money(cbs),
    ibsUF: money(dec(tot?.IBSCBSTot?.gIBS?.gIBSUF?.vIBSUF)),
    ibsMun: money(dec(tot?.IBSCBSTot?.gIBS?.gIBSMun?.vIBSMun)),
    ibs: money(ibs),
    is: money(is),
    totalCbsIbsIs: money(cbs.plus(ibs).plus(is))
  };

  let totais;
  if (tipo === 'NFE') {
    const produtos = itensNota.flatMap((i) => i.tipo === 'NFE' ? [i.valores] : []);
    const t = (campo: keyof ValoresProduto) => soma(produtos.map((v) => v[campo]));
    // Valor da NF-e: produtos − desconto + ST + frete + seguro + outras + IPI.
    const valorNota = t('vProd').minus(t('vDesc')).plus(t('vICMSST')).plus(t('vFrete'))
      .plus(t('vSeg')).plus(t('vOutro')).plus(t('vIPI'));
    totais = {
      valorProdutos: money(t('vProd')),
      desconto: money(t('vDesc')),
      frete: money(t('vFrete')),
      seguro: money(t('vSeg')),
      outrasDespesas: money(t('vOutro')),
      ipi: money(t('vIPI')),
      icmsSt: money(t('vICMSST')),
      valorNota: money(valorNota),
      icms: money(t('vICMS')),
      pis: money(t('vPIS')),
      cofins: money(t('vCOFINS')),
      ...reforma
    };
  } else {
    const servicos = itensNota.flatMap((i) => i.tipo === 'NFSE' ? [i.valores] : []);
    const t = (campo: keyof ValoresServico) => soma(servicos.map((v) => v[campo]));
    totais = {
      valorServicos: money(t('vServ')),
      desconto: money(t('vDesc')),
      valorNota: money(t('vServ').minus(t('vDesc'))),
      iss: money(t('vISS')),
      pis: money(t('vPIS')),
      cofins: money(t('vCOFINS')),
      ...reforma
    };
  }

  const itensCalculados = itens.filter((item) => item.tributos !== null).length;

  return {
    tipoDocumento: tipo,
    itens,
    totais,
    itensCalculados,
    itensComErro: itens.length - itensCalculados
  };
}
