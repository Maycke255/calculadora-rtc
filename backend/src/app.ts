import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { calculoSchema } from './schemas/calculo.js';
import type { CalculoInput } from './schemas/calculo.js';
import type { RtcRequest } from './types/rtc.js';

interface AppOptions {
  rtcApiUrl: string;
  frontendOrigin: string;
  requestTimeoutMs?: number;
  fetchImplementation?: typeof fetch;
}

export function createApp({
  rtcApiUrl,
  frontendOrigin,
  requestTimeoutMs = 15000,
  fetchImplementation = fetch
}: AppOptions) {
  const app = express();

  app.use(cors({ origin: frontendOrigin }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  app.post('/calculo', async (request, response, next) => {
    const parsed = calculoSchema.safeParse(request.body);

    if (!parsed.success) {
      next(parsed.error);
      return;
    }

    const payload = buildRtcRequest(parsed.data);
    const endpoint = `${rtcApiUrl}/observabilidade/regime-geral`;

    let rtcResponse: Response;
    try {
      rtcResponse = await fetchImplementation(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(requestTimeoutMs)
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      console.error(`Falha ao chamar API RTC${timedOut ? ' (timeout)' : ''}:`, error);
      response.status(timedOut ? 504 : 502).json({
        error: timedOut ? 'A API RTC excedeu o tempo limite.' : 'Não foi possível conectar à API RTC.'
      });
      return;
    }

    let responseBody: unknown;
    try {
      responseBody = await rtcResponse.json();
    } catch (error) {
      console.error('A API RTC retornou uma resposta que não é JSON válido:', error);
      response.status(502).json({ error: 'A API RTC retornou uma resposta inválida.' });
      return;
    }

    const warning = rtcResponse.headers.get('x-warning-dados-simulados');
    if (warning) {
      response.setHeader('x-warning-dados-simulados', warning);
    }

    response.status(rtcResponse.status).json(responseBody);
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error instanceof ZodError) {
      response.status(400).json({
        error: 'Dados da operação inválidos.',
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

function buildRtcRequest(operation: CalculoInput): RtcRequest {
  return {
    id: randomUUID().replaceAll('-', ''),
    versao: '1.0.0',
    uf: operation.uf,
    municipio: operation.municipio,
    dhFatoGerador: operation.dhFatoGerador,
    itens: operation.itens.map((item, index) => ({
      ...item,
      numero: item.numero ?? index + 1
    }))
  };
}

