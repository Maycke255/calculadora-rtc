export const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001').replace(/\/+$/, '');

export type TipoDocumento = 'NFE' | 'NFSE';

export interface Uf { codigo: number; nome: string; sigla: string }
export interface Municipio { codigo: number; nome: string }
export interface Classificacao { codigo: string; descricao: string }
export interface Cst { codigo: string; descricao: string; classificacoesTributarias: Classificacao[] }

export interface ErroReceita { code?: string; title?: string; detail?: string; pointer?: string }

export interface Tributos { cbs: string; ibsUF: string; ibsMun: string; ibs: string; is: string }

export interface ItemResumo {
  numero: number;
  descricao: string | null;
  cst: string;
  cClassTrib: string;
  ncm?: string;
  nbs?: string;
  quantidade?: number;
  unidade?: string;
  valorUnitario?: number;
  valorProduto?: string;
  valorServico?: string;
  desconto: string;
  frete?: string;
  seguro?: string;
  outrasDespesas?: string;
  ipi?: string;
  icmsSt?: string;
  icms?: string;
  iss?: string;
  pis: string;
  cofins: string;
  baseCalculo: string | null;
  estadoItem: string | null;
  erros: ErroReceita[];
  tributos: Tributos | null;
  totalCbsIbsIs: string | null;
}

export type Totais = Record<string, string>;

export interface ResumoNota {
  tipoDocumento: TipoDocumento;
  itens: ItemResumo[];
  totais: Totais;
  itensCalculados: number;
  itensComErro: number;
}

export interface ResultadoCalculo {
  resumoNota: ResumoNota;
  avisoDadosSimulados: string | null;
}

/** Erro devolvido pelo backend, com os detalhes de validação quando houver. */
export class ErroBackend extends Error {
  constructor(message: string, readonly detalhes: Array<{ path: string; message: string }> = []) {
    super(message);
  }
}

async function lerJson(response: Response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function getJson<T>(caminho: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BACKEND_URL}${caminho}`);
  } catch {
    throw new ErroBackend(`Não foi possível conectar ao backend em ${BACKEND_URL}. Ele está rodando?`);
  }
  const body = await lerJson(response);
  if (!response.ok) {
    throw new ErroBackend(body?.title ?? body?.error ?? body?.detail ?? `Erro ${response.status}`);
  }
  return body as T;
}

export const api = {
  ufs: () => getJson<Uf[]>('/tabelas/ufs'),
  municipios: (siglaUf: string) => getJson<Municipio[]>(`/tabelas/municipios?${new URLSearchParams({ siglaUf })}`),
  csts: (data: string, siglaDfe: TipoDocumento) =>
    getJson<Cst[]>(`/tabelas/cst?${new URLSearchParams({ data, siglaDfe })}`),
  ncm: (ncm: string, data: string) => getJson<Record<string, unknown>>(`/tabelas/ncm?${new URLSearchParams({ ncm, data })}`),
  nbs: (nbs: string, data: string) => getJson<Record<string, unknown>>(`/tabelas/nbs?${new URLSearchParams({ nbs, data })}`),

  async calcular(payload: unknown): Promise<ResultadoCalculo> {
    let response: Response;
    try {
      response = await fetch(`${BACKEND_URL}/calculo`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      });
    } catch {
      throw new ErroBackend(`Não foi possível conectar ao backend em ${BACKEND_URL}. Ele está rodando?`);
    }
    const body = await lerJson(response);
    if (!response.ok || !body?.resumoNota) {
      throw new ErroBackend(body?.error ?? body?.title ?? `Erro ${response.status} no cálculo.`, body?.details ?? []);
    }
    return {
      resumoNota: body.resumoNota as ResumoNota,
      avisoDadosSimulados: response.headers.get('x-warning-dados-simulados')
    };
  }
};

/** A Receita devolve algumas descrições com HTML (ex.: "140cm<sup>2</sup>"). */
function textoSemHtml(texto: string) {
  return texto
    .replace(/<sup>\s*2\s*<\/sup>/gi, '²')
    .replace(/<sup>\s*3\s*<\/sup>/gi, '³')
    .replace(/<[^>]*>/g, '')
    .trim();
}

/** Descrição mais específica de uma NCM/NBS (subitem → item → ... → capítulo). */
export function descricaoNomenclatura(dados: Record<string, unknown>): string {
  for (const campo of ['subitem', 'item', 'subposicao', 'posicao', 'capitulo']) {
    const valor = dados[campo];
    if (typeof valor === 'string' && valor.trim()) return textoSemHtml(valor);
  }
  return 'Encontrado';
}
