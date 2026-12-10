export const WARNING_HEADER = 'x-warning-dados-simulados';

export interface RtcClientOptions {
  rtcApiUrl: string;
  requestTimeoutMs: number;
  fetchImplementation: typeof fetch;
}

export type RtcResult =
  | { ok: true; status: number; body: unknown; warning: string | null }
  | { ok: false; status: number; error: string };

/**
 * Chama a API RTC e devolve status, corpo JSON e o aviso de dados simulados.
 * Falhas de rede, timeout e respostas que não são JSON viram erros 502/504.
 */
export async function callRtc(
  { rtcApiUrl, requestTimeoutMs, fetchImplementation }: RtcClientOptions,
  path: string,
  init: RequestInit = {}
): Promise<RtcResult> {
  let response: Response;
  try {
    response = await fetchImplementation(`${rtcApiUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(requestTimeoutMs)
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    console.error(`Falha ao chamar API RTC${timedOut ? ' (timeout)' : ''}:`, error);
    return timedOut
      ? { ok: false, status: 504, error: 'A API RTC excedeu o tempo limite.' }
      : { ok: false, status: 502, error: 'Não foi possível conectar à API RTC.' };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    console.error('A API RTC retornou uma resposta que não é JSON válido:', error);
    return { ok: false, status: 502, error: 'A API RTC retornou uma resposta inválida.' };
  }

  return { ok: true, status: response.status, body, warning: response.headers.get(WARNING_HEADER) };
}
