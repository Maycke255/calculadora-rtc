import { z } from 'zod';

const aliquotasNominaisSchema = z.object({
  cbs: z.number().min(0).max(100).optional(),
  ibsEstadual: z.number().min(0).max(100).optional(),
  ibsMunicipal: z.number().min(0).max(100).optional(),
  impostoSeletivo: z.record(z.string(), z.unknown()).optional()
}).passthrough();

const itemSchema = z.object({
  numero: z.number().int().min(1).max(9999999).optional(),
  ncm: z.string().optional(),
  nbs: z.string().optional(),
  cst: z.string().regex(/^\d{3}$/, 'cst deve conter 3 dígitos.'),
  cClassTrib: z.string().regex(/^\d{6}$/, 'cClassTrib deve conter 6 dígitos.'),
  baseCalculo: z.number().min(0).optional(),
  quantidade: z.number().min(0).optional(),
  unidade: z.string().optional(),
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
    if (ano >= 2027 && !item.aliquotasNominais) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['itens', index, 'aliquotasNominais'],
        message: 'aliquotasNominais é obrigatório a partir de 2027.'
      });
    } else if (ano < 2027 && item.aliquotasNominais) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['itens', index, 'aliquotasNominais'],
        message: 'aliquotasNominais não deve ser informado antes de 2027.'
      });
    }
  });
});

export type CalculoInput = z.infer<typeof calculoSchema>;

