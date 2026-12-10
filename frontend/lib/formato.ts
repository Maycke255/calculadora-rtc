/**
 * Formatação e leitura de números. Os valores monetários vêm do backend como
 * string ("42.24") e aqui são apenas formatados para exibição, nunca somados.
 */

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function moeda(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return '—';
  return brl.format(Number(valor));
}

export function numero(valor: number | null | undefined, casas = 4): string {
  if (valor === null || valor === undefined) return '—';
  return valor.toLocaleString('pt-BR', { maximumFractionDigits: casas });
}

/**
 * Converte o texto digitado ("1.234,56", "5,49" ou "5.49") em número.
 * Com vírgula, o ponto é separador de milhar; sem vírgula, o ponto é decimal.
 * Retorna undefined para campo vazio e NaN para texto inválido.
 */
export function lerNumero(texto: string): number | undefined {
  const limpo = texto.trim().replace(/\s/g, '');
  if (!limpo) return undefined;
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo;
  if (!/^\d+(\.\d+)?$/.test(normalizado)) return Number.NaN;
  return Number(normalizado);
}

/** Data de hoje no formato AAAA-MM-DD, no fuso do navegador. */
export function hoje(): string {
  const agora = new Date();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${agora.getFullYear()}-${mes}-${dia}`;
}

export const ESTADOS_ITEM: Record<string, { rotulo: string; tom: 'ok' | 'aviso' | 'erro' }> = {
  CALCULADO: { rotulo: 'Calculado', tom: 'ok' },
  CALCULO_SIMULADO: { rotulo: 'Simulado', tom: 'aviso' },
  INCONSISTENCIA_ENTRADA: { rotulo: 'Erro nos dados', tom: 'erro' },
  NAO_IMPLEMENTADO: { rotulo: 'Não implementado', tom: 'erro' },
  FALHA_TECNICA: { rotulo: 'Falha técnica', tom: 'erro' }
};
