import { Router, type Request } from 'express';
import { z } from 'zod';
import { TtlCache } from '../cache.js';
import { callRtc, WARNING_HEADER, type RtcClientOptions } from '../rtcClient.js';

interface CachedResponse {
  status: number;
  body: unknown;
  warning: string | null;
}

const data = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data deve estar no formato AAAA-MM-DD.');
const digits = (name: string, min: number, max: number) =>
  z.string().regex(new RegExp(`^\\d{${min},${max}}$`), `${name} deve conter de ${min} a ${max} dígitos.`);

const cst = digits('cst', 3, 3);
const cClassTrib = digits('cClassTrib', 6, 6);

/**
 * Cada rota valida a query (e os parâmetros de caminho) e monta o caminho
 * correspondente em /dados-abertos da API RTC.
 */
const routes: Array<{
  path: string;
  schema: z.ZodType<Record<string, string>>;
  upstream: (input: Record<string, string>) => string;
}> = [
  {
    path: '/ufs',
    schema: z.object({}),
    upstream: () => '/dados-abertos/ufs'
  },
  {
    path: '/municipios',
    schema: z.object({ siglaUf: z.string().regex(/^[A-Z]{2}$/, 'siglaUf deve ter duas letras maiúsculas.') }),
    upstream: (q) => `/dados-abertos/ufs/municipios?${new URLSearchParams(q)}`
  },
  {
    // CSTs de CBS/IBS com as classificações tributárias aninhadas.
    path: '/cst',
    schema: z.object({ data, siglaDfe: z.string().regex(/^[A-Za-z]{2,10}$/).optional() }),
    upstream: (q) => `/dados-abertos/situacoes-tributarias/cbs-ibs?${new URLSearchParams(q)}`
  },
  {
    // Lista de cClassTrib, filtrada por CST quando informado.
    path: '/cclasstrib',
    schema: z.object({ data, cst: cst.optional() }),
    upstream: ({ data, cst }) => cst
      ? `/dados-abertos/classificacoes-tributarias/cbs-ibs/${cst}?${new URLSearchParams({ data })}`
      : `/dados-abertos/classificacoes-tributarias/cbs-ibs?${new URLSearchParams({ data })}`
  },
  {
    path: '/cclasstrib/:codigo',
    schema: z.object({ data, codigo: cClassTrib }),
    upstream: ({ data, codigo }) =>
      `/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/${codigo}?${new URLSearchParams({ data })}`
  },
  {
    path: '/ncm',
    schema: z.object({ data, ncm: digits('ncm', 2, 8) }),
    upstream: (q) => `/dados-abertos/ncm?${new URLSearchParams(q)}`
  },
  {
    path: '/nbs',
    schema: z.object({ data, nbs: digits('nbs', 1, 9) }),
    upstream: (q) => `/dados-abertos/nbs?${new URLSearchParams(q)}`
  },
  {
    // Alíquotas de referência só existem para 2026; em 2027+ a Receita responde 404.
    path: '/aliquotas/uniao',
    schema: z.object({ data }),
    upstream: (q) => `/dados-abertos/aliquota-uniao?${new URLSearchParams(q)}`
  },
  {
    path: '/aliquotas/uf',
    schema: z.object({ data, codigoUf: digits('codigoUf', 2, 2) }),
    upstream: (q) => `/dados-abertos/aliquota-uf?${new URLSearchParams(q)}`
  },
  {
    path: '/aliquotas/municipio',
    schema: z.object({ data, codigoMunicipio: digits('codigoMunicipio', 7, 7) }),
    upstream: (q) => `/dados-abertos/aliquota-municipio?${new URLSearchParams(q)}`
  }
];

export function createTabelasRouter(client: RtcClientOptions, cacheTtlMs: number) {
  const router = Router();
  const cache = new TtlCache<CachedResponse>(cacheTtlMs);

  for (const route of routes) {
    router.get(route.path, async (request: Request, response, next) => {
      const parsed = route.schema.safeParse({ ...request.query, ...request.params });
      if (!parsed.success) {
        next(parsed.error);
        return;
      }

      const path = route.upstream(parsed.data);
      let result = cache.get(path);

      if (!result) {
        const rtc = await callRtc(client, path, { headers: { accept: 'application/json' } });
        if (!rtc.ok) {
          response.status(rtc.status).json({ error: rtc.error });
          return;
        }
        result = { status: rtc.status, body: rtc.body, warning: rtc.warning };
        if (rtc.status >= 200 && rtc.status < 300) {
          cache.set(path, result);
        }
      }

      if (result.warning) {
        response.setHeader(WARNING_HEADER, result.warning);
      }
      response.status(result.status).json(result.body);
    });
  }

  return router;
}
