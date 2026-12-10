import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { createCalculoHandler } from './routes/calculo.js';
import { createTabelasRouter } from './routes/tabelas.js';
import { WARNING_HEADER, type RtcClientOptions } from './rtcClient.js';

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

  app.post('/calculo', createCalculoHandler(client));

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
