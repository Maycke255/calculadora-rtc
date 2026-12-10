import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import {
  componentesBaseProduto,
  entradaBaseServico,
  montarResumoNota,
  TP_DOC,
  valoresProduto,
  valoresServico,
  type ItemNota
} from '../nota.js';
import { callRtc, WARNING_HEADER, type RtcClientOptions } from '../rtcClient.js';
import { calculoSchema, type CalculoInput } from '../schemas/calculo.js';
import type { RtcItemInput, RtcRequest } from '../types/rtc.js';

interface BaseNfseResposta {
  baseRG?: number | null;
  erros?: unknown[];
}

class ErroBaseServico extends Error {
  constructor(readonly status: number, readonly body: unknown) {
    super('Falha ao calcular a base de cálculo do serviço.');
  }
}

/**
 * POST /calculo
 *
 * Produto (NF-e): os componentes do item (produto, frete, desconto, ICMS, PIS,
 * Cofins...) vão em gComponentesBC e a Receita calcula a base conforme a lei
 * do ano. Serviço (NFS-e): a base vem antes de /base-calculo/base-calculo-unificada-nfse
 * e vai como baseCalculo. Nos dois casos, tpDoc faz a Receita recusar
 * classificações tributárias que não pertencem ao documento.
 */
export function createCalculoHandler(client: RtcClientOptions): RequestHandler {
  return async (request, response, next) => {
    const parsed = calculoSchema.safeParse(request.body);
    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    const operacao = parsed.data;
    let preparados: Array<{ itemNota: ItemNota; rtcItem: RtcItemInput }>;
    try {
      preparados = await prepararItens(client, operacao);
    } catch (error) {
      if (error instanceof ErroBaseServico) {
        response.status(error.status).json(error.body);
        return;
      }
      next(error);
      return;
    }

    const payload: RtcRequest = {
      id: randomUUID().replaceAll('-', ''),
      versao: '1.0.0',
      tpDoc: TP_DOC[operacao.tipoDocumento],
      uf: operacao.uf,
      municipio: operacao.municipio,
      dhFatoGerador: operacao.dhFatoGerador,
      itens: preparados.map((p) => p.rtcItem)
    };

    const result = await callRtc(client, '/observabilidade/regime-geral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }

    if (result.warning) {
      response.setHeader(WARNING_HEADER, result.warning);
    }

    // Resposta da Receita intacta, mais o resumo no formato de nota.
    const body = result.status === 200 && result.body && typeof result.body === 'object'
      ? {
          ...result.body,
          resumoNota: montarResumoNota(operacao.tipoDocumento, preparados.map((p) => p.itemNota), result.body)
        }
      : result.body;

    response.status(result.status).json(body);
  };
}

async function prepararItens(client: RtcClientOptions, operacao: CalculoInput) {
  const ano = Number(operacao.dhFatoGerador.slice(0, 4));

  if (operacao.tipoDocumento === 'NFE') {
    return operacao.itens.map((item, index) => {
      const numero = item.numero ?? index + 1;
      const valores = valoresProduto(item);
      const {
        descricao: _descricao, valorUnitario: _valorUnitario, desconto: _desconto, frete: _frete,
        seguro: _seguro, outrasDespesas: _outrasDespesas, ipi: _ipi, icmsSt: _icmsSt,
        icms: _icms, pis: _pis, cofins: _cofins, ...rtcItem
      } = item;
      return {
        itemNota: { tipo: 'NFE' as const, numero, item, valores },
        rtcItem: { ...rtcItem, numero, gComponentesBC: componentesBaseProduto(valores) }
      };
    });
  }

  return Promise.all(operacao.itens.map(async (item, index) => {
    const numero = item.numero ?? index + 1;
    const valores = valoresServico(item);
    const baseCalculo = await calcularBaseServico(client, ano, numero, entradaBaseServico(ano, valores));
    const {
      descricao: _descricao, valorServico: _valorServico, desconto: _desconto,
      iss: _iss, pis: _pis, cofins: _cofins, ...rtcItem
    } = item;
    return {
      itemNota: { tipo: 'NFSE' as const, numero, item, valores },
      rtcItem: { ...rtcItem, numero, baseCalculo }
    };
  }));
}

async function calcularBaseServico(client: RtcClientOptions, ano: number, numero: number, entrada: object) {
  const result = await callRtc(client, '/base-calculo/base-calculo-unificada-nfse', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(entrada)
  });

  if (!result.ok) {
    throw new ErroBaseServico(result.status, { error: result.error });
  }

  const body = result.body as BaseNfseResposta;
  if (result.status !== 200 || (body.erros?.length ?? 0) > 0 || typeof body.baseRG !== 'number') {
    throw new ErroBaseServico(422, {
      error: `A Receita não calculou a base de cálculo do serviço do item ${numero} (ano ${ano}).`,
      details: body
    });
  }

  return body.baseRG;
}
