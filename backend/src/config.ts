const port = Number(process.env.PORT ?? 3001);
const requestTimeoutMs = Number(process.env.RTC_REQUEST_TIMEOUT_MS ?? 15000);
const tabelasCacheTtlMs = Number(process.env.TABELAS_CACHE_TTL_MS ?? 3600000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT precisa ser um número entre 1 e 65535.');
}

if (!Number.isInteger(requestTimeoutMs) || requestTimeoutMs < 1) {
  throw new Error('RTC_REQUEST_TIMEOUT_MS precisa ser um inteiro positivo.');
}

if (!Number.isInteger(tabelasCacheTtlMs) || tabelasCacheTtlMs < 0) {
  throw new Error('TABELAS_CACHE_TTL_MS precisa ser um inteiro não negativo.');
}

export const config = {
  port,
  rtcApiUrl: (process.env.RTC_API_URL ?? 'http://localhost:8081/api/calculadora').replace(/\/+$/, ''),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:3000',
  requestTimeoutMs,
  tabelasCacheTtlMs
};

