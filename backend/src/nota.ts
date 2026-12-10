import { Decimal } from 'decimal.js';
import type { CalculoInput } from './schemas/calculo.js';
import type { RtcItemInput } from './types/rtc.js';

type ItemInput = CalculoInput['itens'][number];

/** Valores comerciais do item, como numa nota fiscal (strings com 2 casas). */
interface ValoresItem {
  numero: number;
  descricao: string | null;
  quantidade: number | null;
  unidade: string | null;
  valorUnitario: number | null;
  valorProdutos: string;
  desconto: string;
  frete: string;
  seguro: string;
  outrasDespesas: string;
  baseCalculo: string | null;
}

const ZERO = new Decimal(0);
const dec = (value: number | string | undefined | null) =>
  value === undefined || value === null ? ZERO : new Decimal(String(value));
const money = (value: Decimal) => value.toFixed(2, Decimal.ROUND_HALF_UP);

/** Valor dos produtos do item: quantidade × valor unitário, arredondado em 2 casas. */
export function valorProdutosItem(quantidade: number, valorUnitario: number): Decimal {
  return dec(quantidade).times(dec(valorUnitario)).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

/**
 * Base de cálculo do item a partir dos valores comerciais:
 * produtos + frete + seguro + outras despesas − desconto.
 */
export function baseCalculoItem(item: ItemInput): Decimal | null {
  if (item.valorUnitario === undefined || item.quantidade === undefined) return null;
  return valorProdutosItem(item.quantidade, item.valorUnitario)
    .plus(dec(item.frete))
    .plus(dec(item.seguro))
    .plus(dec(item.outrasDespesas))
    .minus(dec(item.desconto));
}

/**
 * Separa o que vai para a Receita do que fica só no resumo da nota.
 * Itens com valorUnitario têm a baseCalculo preenchida pelo backend.
 */
export function prepararItens(itens: ItemInput[]): { rtcItens: RtcItemInput[]; valores: ValoresItem[] } {
  const rtcItens: RtcItemInput[] = [];
  const valores: ValoresItem[] = [];

  itens.forEach((item, index) => {
    const { descricao, valorUnitario, desconto, frete, seguro, outrasDespesas, ...rtcItem } = item;
    const numero = item.numero ?? index + 1;
    const baseCalculada = baseCalculoItem(item);

    rtcItens.push({
      ...rtcItem,
      numero,
      ...(baseCalculada ? { baseCalculo: baseCalculada.toNumber() } : {})
    });

    const valorProdutos = valorUnitario !== undefined && item.quantidade !== undefined
      ? valorProdutosItem(item.quantidade, valorUnitario)
      : dec(item.baseCalculo);

    valores.push({
      numero,
      descricao: descricao ?? null,
      quantidade: item.quantidade ?? null,
      unidade: item.unidade ?? null,
      valorUnitario: valorUnitario ?? null,
      valorProdutos: money(valorProdutos),
      desconto: money(dec(desconto)),
      frete: money(dec(frete)),
      seguro: money(dec(seguro)),
      outrasDespesas: money(dec(outrasDespesas)),
      baseCalculo: baseCalculada
        ? money(baseCalculada)
        : item.baseCalculo !== undefined ? money(dec(item.baseCalculo)) : null
    });
  });

  return { rtcItens, valores };
}

// Formato (parcial) da resposta da observabilidade da Receita.
interface RtcObjeto {
  nObj?: number;
  estadoItem?: string;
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

const CALCULADOS = new Set(['CALCULADO', 'CALCULO_SIMULADO']);

/**
 * Monta o resumo da nota: valores comerciais calculados pelo backend e
 * tributos copiados da resposta da Receita (sem recalcular nenhum tributo).
 * Os totais de tributos vêm do total da Receita, que soma só os itens calculados.
 */
export function montarResumoNota(valores: ValoresItem[], resposta: unknown) {
  const rtc = (resposta ?? {}) as RtcResposta;
  const objetos = new Map((rtc.objetos ?? []).map((objeto) => [objeto.nObj, objeto]));

  const itens = valores.map((valor) => {
    const objeto = objetos.get(valor.numero);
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

    return {
      ...valor,
      baseCalculo: g?.vBC ?? valor.baseCalculo,
      estadoItem,
      tributos,
      totalTributos: tributos ? money(dec(tributos.cbs).plus(dec(tributos.ibs)).plus(dec(tributos.is))) : null
    };
  });

  const soma = (campo: 'valorProdutos' | 'desconto' | 'frete' | 'seguro' | 'outrasDespesas') =>
    valores.reduce((total, valor) => total.plus(dec(valor[campo])), ZERO);

  const valorProdutos = soma('valorProdutos');
  const desconto = soma('desconto');
  const frete = soma('frete');
  const seguro = soma('seguro');
  const outrasDespesas = soma('outrasDespesas');
  const valorNota = valorProdutos.minus(desconto).plus(frete).plus(seguro).plus(outrasDespesas);

  const tot = rtc.total?.tribCalc;
  const cbs = dec(tot?.IBSCBSTot?.gCBS?.vCBS);
  const ibs = dec(tot?.IBSCBSTot?.gIBS?.vIBS);
  const is = dec(tot?.ISTot?.vIS);
  const totalTributos = cbs.plus(ibs).plus(is);

  const itensCalculados = itens.filter((item) => item.tributos !== null).length;

  return {
    itens,
    totais: {
      valorProdutos: money(valorProdutos),
      desconto: money(desconto),
      frete: money(frete),
      seguro: money(seguro),
      outrasDespesas: money(outrasDespesas),
      valorNota: money(valorNota),
      baseCalculo: money(dec(tot?.IBSCBSTot?.vBCIBSCBS)),
      cbs: money(cbs),
      ibsUF: money(dec(tot?.IBSCBSTot?.gIBS?.gIBSUF?.vIBSUF)),
      ibsMun: money(dec(tot?.IBSCBSTot?.gIBS?.gIBSMun?.vIBSMun)),
      ibs: money(ibs),
      is: money(is),
      totalTributos: money(totalTributos),
      valorNotaComTributos: money(valorNota.plus(totalTributos))
    },
    itensCalculados,
    itensComErro: itens.length - itensCalculados
  };
}
