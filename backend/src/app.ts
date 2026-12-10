import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { montarResumoNota, prepararItens } from './nota.js';
import { createTabelasRouter } from './routes/tabelas.js';
import { callRtc, WARNING_HEADER, type RtcClientOptions } from './rtcClient.js';
import { calculoSchema } from './schemas/calculo.js';
import type { CalculoInput } from './schemas/calculo.js';
import type { RtcItemInput, RtcRequest } from './types/rtc.js';

interface AppOptions {
  rtcApiUrl: string;
  frontendOrigin: string;
  requestTimeoutMs?: number;
  tabelasCacheTtlMs?: number;
  fetchImplementation?: typeof fetch;
}

export function createApp({
  rtcApiUrl,
  frontendOrigin,
  requestTimeoutMs = 15000,
  tabelasCacheTtlMs = 60 * 60 * 1000,
  fetchImplementation = fetch
}: AppOptions) {
  const app = express();
  const client: RtcClientOptions = { rtcApiUrl, requestTimeoutMs, fetchImplementation };

  app.use(cors({ origin: frontendOrigin, exposedHeaders: [WARNING_HEADER] }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.use('/tabelas', createTabelasRouter(client, tabelasCacheTtlMs));

  app.post('/calculo', async (request, response, next) => {
    const parsed = calculoSchema.safeParse(request.body);

    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    const { rtcItens, valores } = prepararItens(parsed.data.itens);
    const result = await callRtc(client, '/observabilidade/regime-geral', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(buildRtcRequest(parsed.data, rtcItens))
    });

    if (!result.ok) {
      response.status(result.status).json({ error: result.error });
      return;
    }

    if (result.warning) {
      response.setHeader(WARNING_HEADER, result.warning);
    }

    // Resposta da Receita intacta, mais o resumo da nota (valores comerciais e totais).
    const body = result.status === 200 && result.body && typeof result.body === 'object'
      ? { ...result.body, resumoNota: montarResumoNota(valores, result.body) }
      : result.body;

    response.status(result.status).json(body);
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof ZodError) {
      response.status(400).json({
        error: 'Dados da requisição inválidos.',
        details: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message
        }))
      });
      return;
    }

    if (error instanceof SyntaxError && 'body' in error) {
      response.status(400).json({ error: 'O corpo da requisição não contém JSON válido.' });
      return;
    }

    console.error('Erro inesperado no backend RTC:', error);
    response.status(500).json({ error: 'Erro interno ao processar o cálculo.' });
  };
  app.use(errorHandler);

  return app;
}

function buildRtcRequest(operation: CalculoInput, itens: RtcItemInput[]): RtcRequest {
  return {
    id: randomUUID().replaceAll('-', ''),
    versao: '1.0.0',
    uf: operation.uf,
    municipio: operation.municipio,
    dhFatoGerador: operation.dhFatoGerador,
    itens
  };
}

