import { z } from 'zod';
import { baseCalculoItem } from '../nota.js';

/** Valor em reais: não negativo e com no máximo 2 casas decimais. */
const valorMonetario = z.number().min(0).refine(
  (valor) => Number.isInteger(Math.round(valor * 100 * 1e6) / 1e6),
  'deve ter no máximo 2 casas decimais.'
);

const aliquotasNominaisSchema = z.object({
  cbs: z.number().min(0).max(100).optional(),
  ibsEstadual: z.number().min(0).max(100).optional(),
  ibsMunicipal: z.number().min(0).max(100).optional(),
  impostoSeletivo: z.record(z.string(), z.unknown()).optional()
}).passthrough();

const itemSchema = z.object({
  numero: z.number().int().min(1).max(9999999).optional(),
  descricao: z.string().max(120).optional(),
  ncm: z.string().optional(),
  nbs: z.string().optional(),
  cst: z.string().regex(/^\d{3}$/, 'cst deve conter 3 dígitos.'),
  cClassTrib: z.string().regex(/^\d{6}$/, 'cClassTrib deve conter 6 dígitos.'),
  baseCalculo: z.number().min(0).optional(),
  quantidade: z.number().min(0).optional(),
  unidade: z.string().optional(),
  // Valores comerciais: com valorUnitario, o backend calcula
  // baseCalculo = quantidade × valorUnitario + frete + seguro + outrasDespesas − desconto.
  valorUnitario: z.number().min(0).optional(),
  desconto: valorMonetario.optional(),
  frete: valorMonetario.optional(),
  seguro: valorMonetario.optional(),
  outrasDespesas: valorMonetario.optional(),
  aliquotasNominais: aliquotasNominaisSchema.optional(),
  impostoSeletivo: z.record(z.string(), z.unknown()).optional(),
  tributacaoRegular: z.record(z.string(), z.unknown()).optional(),
  gComponentesBC: z.record(z.string(), z.unknown()).optional()
}).passthrough();

export const calculoSchema = z.object({
  uf: z.string().regex(/^[A-Z]{2}$/, 'uf deve ser a sigla de duas letras maiúsculas.'),
  municipio: z.number().int().min(0).max(9999999),
  dhFatoGerador: z.string().datetime({ offset: true }),
  itens: z.array(itemSchema).min(1)
}).superRefine((operacao, context) => {
  const ano = Number(operacao.dhFatoGerador.slice(0, 4));

  operacao.itens.forEach((item, index) => {
    const erro = (campo: string, message: string) =>
      context.addIssue({ code: 'custom', path: ['itens', index, campo], message });

    if (ano >= 2027 && !item.aliquotasNominais) {
      erro('aliquotasNominais', 'aliquotasNominais é obrigatório a partir de 2027.');
    } else if (ano < 2027 && item.aliquotasNominais) {
      erro('aliquotasNominais', 'aliquotasNominais não deve ser informado antes de 2027.');
    }

    if (item.valorUnitario !== undefined) {
      if (item.quantidade === undefined) {
        erro('quantidade', 'quantidade é obrigatória quando valorUnitario é informado.');
      }
      if (item.baseCalculo !== undefined) {
        erro('baseCalculo', 'informe valorUnitario ou baseCalculo, não os dois: a base é calculada a partir do valor do item.');
      }
      if (item.gComponentesBC !== undefined) {
        erro('gComponentesBC', 'informe valorUnitario ou gComponentesBC, não os dois.');
      }
      const base = baseCalculoItem(item);
      if (base && base.isNegative()) {
        erro('desconto', 'o desconto não pode ser maior que o valor do item com frete, seguro e outras despesas.');
      }
    } else {
      for (const campo of ['desconto', 'frete', 'seguro', 'outrasDespesas'] as const) {
        if (item[campo] !== undefined) {
          erro(campo, `${campo} só pode ser informado junto com valorUnitario e quantidade.`);
        }
      }
    }
  });
});

export type CalculoInput = z.infer<typeof calculoSchema>;
