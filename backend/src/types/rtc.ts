export interface RtcItemInput {
  numero?: number;
  [key: string]: unknown;
}

export interface RtcRequest {
  id: string;
  versao: string;
  uf: string;
  municipio: number;
  dhFatoGerador: string;
  itens: RtcItemInput[];
}

