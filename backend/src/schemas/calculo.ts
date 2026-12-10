import { z } from 'zod';
import { valoresProduto } from '../nota.js';

// Mensagens de validação em português; campo ausente vira "campo obrigatório".
z.config(z.locales.pt());
z.config({
  customError: (issue) => issue.code === 'invalid_type' && issue.input === undefined ? 'campo obrigatório.' : undefined
});

const casasDecimais = (maximo: number) => (valor: number) =>
  Number.isInteger(Math.round(valor * 10 ** maximo * 1e6) / 1e6);

/** Valor em reais: não negativo e com no máximo 2 casas decimais. */
const valorMonetario = z.number().min(0).refine(casasDecimais(2), 'deve ter no máximo 2 casas decimais.');

/** Tributo atual (ICMS, ISS, PIS, Cofins): alíquota em % ou valor em reais, um dos dois. */
const tributoAtualSchema = z.object({
  aliquota: z.number().min(0).max(100).optional(),
  valor: valorMonetario.optional()
}).strict().refine(
  (tributo) => (tributo.aliquota === undefined) !== (tributo.valor === undefined),
  'informe aliquota ou valor, um dos dois.'
);

const aliquotasNominaisSchema = z.object({
  cbs: z.number().min(0).max(100).optional(),
  ibsEstadual: z.number().min(0).max(100).optional(),
  ibsMunicipal: z.number().min(0).max(100).optional(),
  impostoSeletivo: z.record(z.string(), z.unknown()).optional()
}).passthrough();

const comumItem = {
  numero: z.number().int().min(1).max(9999999).optional(),
  descricao: z.string().max(120).optional(),
  cst: z.string().regex(/^\d{3}$/, 'cst deve conter 3 dígitos.'),
  cClassTrib: z.string().regex(/^\d{6}$/, 'cClassTrib deve conter 6 dígitos.'),
  desconto: valorMonetario.optional(),
  pis: tributoAtualSchema.optional(),
  cofins: tributoAtualSchema.optional(),
  aliquotasNominais: aliquotasNominaisSchema.optional(),
  tributacaoRegular: z.record(z.string(), z.unknown()).optional()
};

// Campos de um tipo de documento que não podem aparecer no outro: a validação
// de campo garante a mensagem mesmo quando o item tem outros erros.
const CAMPOS_SO_PRODUTO = ['ncm', 'quantidade', 'unidade', 'valorUnitario', 'frete', 'seguro',
  'outrasDespesas', 'ipi', 'icmsSt', 'icms', 'impostoSeletivo'] as const;
const CAMPOS_SO_SERVICO = ['nbs', 'valorServico', 'iss'] as const;
// A base de cálculo é sempre calculada (backend + Receita), nunca informada.
const CAMPOS_PROIBIDOS = ['baseCalculo', 'gComponentesBC'] as const;

const proibidos = (campos: readonly string[], mensagem: (campo: string) => string) =>
  Object.fromEntries(campos.map((campo) => [campo, z.undefined({ error: mensagem(campo) }).optional()]));
const baseProibida = proibidos(CAMPOS_PROIBIDOS,
  (campo) => `${campo} não deve ser informado: a base de cálculo é calculada a partir dos valores do item.`);

const itemProdutoSchema = z.object({
  ...comumItem,
  ncm: z.string().regex(/^\d{8}$/, 'ncm deve conter 8 dígitos.'),
  quantidade: z.number().positive('quantidade deve ser maior que zero.')
    .refine(casasDecimais(4), 'quantidade deve ter no máximo 4 casas decimais.'),
  unidade: z.string().trim().min(1, 'unidade é obrigatória.').max(6),
  valorUnitario: z.number().positive('valorUnitario deve ser maior que zero.')
    .refine(casasDecimais(10), 'valorUnitario deve ter no máximo 10 casas decimais.'),
  frete: valorMonetario.optional(),
  seguro: valorMonetario.optional(),
  outrasDespesas: valorMonetario.optional(),
  ipi: valorMonetario.optional(),
  icmsSt: valorMonetario.optional(),
  icms: tributoAtualSchema.optional(),
  impostoSeletivo: z.record(z.string(), z.unknown()).optional(),
  ...proibidos(CAMPOS_SO_SERVICO, (campo) => `${campo} é de serviço: use tipoDocumento NFSE (aba Serviços).`),
  ...baseProibida
}).strict();

const itemServicoSchema = z.object({
  ...comumItem,
  nbs: z.string().regex(/^\d{9}$/, 'nbs deve conter 9 dígitos.'),
  valorServico: valorMonetario.refine((valor) => valor > 0, 'valorServico deve ser maior que zero.'),
  iss: tributoAtualSchema.optional(),
  ...proibidos(CAMPOS_SO_PRODUTO, (campo) => `${campo} é de produto: use tipoDocumento NFE (aba Produtos).`),
  ...baseProibida
}).strict();

const comumOperacao = {
  uf: z.string().regex(/^[A-Z]{2}$/, 'uf deve ser a sigla de duas letras maiúsculas.'),
  municipio: z.number().int().min(0).max(9999999),
  dhFatoGerador: z.string().datetime({ offset: true })
};

export const calculoSchema = z.discriminatedUnion('tipoDocumento', [
  z.object({ ...comumOperacao, tipoDocumento: z.literal('NFE'), itens: z.array(itemProdutoSchema).min(1) }),
  z.object({ ...comumOperacao, tipoDocumento: z.literal('NFSE'), itens: z.array(itemServicoSchema).min(1) })
], { error: 'tipoDocumento deve ser NFE (produtos) ou NFSE (serviços).' }).superRefine((operacao, context) => {
  const ano = Number(operacao.dhFatoGerador.slice(0, 4));

  operacao.itens.forEach((item, index) => {
    const erro = (campo: string, message: string) =>
      context.addIssue({ code: 'custom', path: ['itens', index, campo], message });
    const presente = (campo: string) => (item as Record<string, unknown>)[campo] !== undefined;

    if (ano >= 2027 && !item.aliquotasNominais) {
      erro('aliquotasNominais', 'aliquotasNominais é obrigatório a partir de 2027.');
    } else if (ano < 2027 && item.aliquotasNominais) {
      erro('aliquotasNominais', 'aliquotasNominais não deve ser informado antes de 2027.');
    }

    // PIS e Cofins são extintos em 2027; ICMS e ISS, em 2033.
    for (const campo of ['pis', 'cofins']) {
      if (ano >= 2027 && presente(campo)) erro(campo, `${campo} não existe a partir de 2027 (substituído pela CBS).`);
    }
    for (const campo of ['icms', 'icmsSt', 'iss']) {
      if (ano >= 2033 && presente(campo)) erro(campo, `${campo} não existe a partir de 2033 (substituído pelo IBS).`);
    }

    if (operacao.tipoDocumento === 'NFE') {
      const produto = operacao.itens[index];
      const v = valoresProduto(produto);
      if (v.vProd.plus(v.vFrete).plus(v.vSeg).plus(v.vOutro).minus(v.vDesc).isNegative()) {
        erro('desconto', 'o desconto não pode ser maior que o valor do item com frete, seguro e outras despesas.');
      }
    } else {
      const servico = operacao.itens[index];
      if ((servico.desconto ?? 0) > servico.valorServico) {
        erro('desconto', 'o desconto não pode ser maior que o valor do serviço.');
      }
    }
  });
});

export type CalculoInput = z.infer<typeof calculoSchema>;
export type ItemProduto = Extract<CalculoInput, { tipoDocumento: 'NFE' }>['itens'][number];
export type ItemServico = Extract<CalculoInput, { tipoDocumento: 'NFSE' }>['itens'][number];
export type TributoAtual = z.infer<typeof tributoAtualSchema>;
