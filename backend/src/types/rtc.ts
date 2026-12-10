export interface RtcItemInput {
  numero?: number;
  [key: string]: unknown;
}

export interface RtcRequest {
  id: string;
  versao: string;
  tpDoc?: number;
  uf: string;
  municipio: number;
  dhFatoGerador: string;
  itens: RtcItemInput[];
}

