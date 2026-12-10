# Backend RTC

Backend Express que valida a operação recebida pelo frontend e encaminha o
cálculo à API local da Receita Federal.

## Requisitos

- Node.js 22 ou superior
- API RTC Regime Regular ativa

## Executar

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

O servidor fica em `http://localhost:3001`. A URL da API RTC e a origem
permitida do frontend podem ser configuradas no `.env`.

## Endpoint

`POST /calculo` recebe `{ uf, municipio, dhFatoGerador, itens }`. O backend
gera o identificador da operação, valida os dados e encaminha a solicitação
para `POST /observabilidade/regime-geral`. A resposta da Receita, incluindo
`objetos` e `total`, é devolvida sem recalcular valores; o header
`x-warning-dados-simulados`, quando presente, também é repassado.

Cada item precisa informar `cst` e `cClassTrib`. A partir de 2027,
`aliquotasNominais` é obrigatório; para datas anteriores, não deve ser
informado. Campos adicionais aceitos pela API da Receita são preservados.

### Valores do item e resumo da nota

Em vez de `baseCalculo`, o item pode trazer os valores comerciais, como numa
nota fiscal: `quantidade`, `valorUnitario` e, opcionalmente, `desconto`,
`frete`, `seguro`, `outrasDespesas` e `descricao`. O backend calcula, com
`decimal.js`:

- valor dos produtos = `quantidade × valorUnitario`, arredondado em 2 casas;
- base de cálculo = produtos + frete + seguro + outras despesas − desconto.

Só a base de cálculo vai para a Receita. A resposta traz, além de `objetos` e
`total` da Receita, o bloco `resumoNota`:

- `itens`: valores comerciais, base, estado e tributos (CBS, IBS UF, IBS
  municipal, IBS, IS) de cada item;
- `totais`: soma dos produtos, desconto, frete, seguro, outras despesas,
  `valorNota` (produtos − desconto + frete + seguro + outras), base de
  cálculo, tributos, `totalTributos` e `valorNotaComTributos`;
- `itensCalculados` e `itensComErro`.

Os tributos não são recalculados: por item vêm de `objetos` e os totais vêm de
`total` da Receita, que soma só os itens calculados.

Limitação: a base não desconta ICMS, PIS, Cofins e ISS, como a lei prevê na
transição (2026–2032). Para isso, a Receita aceita o grupo `gComponentesBC`
com `tpDoc` 55/65 (NF-e/NFC-e), ainda não usado pelo backend.

## Tabelas

Rotas `GET /tabelas/...` encaminhadas para `/dados-abertos` da API RTC. Respostas
2xx ficam em cache em memória por `TABELAS_CACHE_TTL_MS` (padrão: 1 hora); erros
(ex.: 404) são repassados e não ficam em cache. O header
`x-warning-dados-simulados` é repassado e exposto ao navegador via CORS.

| Rota do backend | API RTC |
|---|---|
| `/tabelas/ufs` | `/dados-abertos/ufs` |
| `/tabelas/municipios?siglaUf=RS` | `/dados-abertos/ufs/municipios` |
| `/tabelas/cst?data=AAAA-MM-DD[&siglaDfe=]` | `/dados-abertos/situacoes-tributarias/cbs-ibs` (CST com cClassTrib aninhados) |
| `/tabelas/cclasstrib?data=[&cst=200]` | `/dados-abertos/classificacoes-tributarias/cbs-ibs[/{cst}]` |
| `/tabelas/cclasstrib/{codigo}?data=` | `/dados-abertos/classificacoes-tributarias/cbs-ibs/class-trib/{codigo}` |
| `/tabelas/ncm?ncm=&data=` | `/dados-abertos/ncm` |
| `/tabelas/nbs?nbs=&data=` | `/dados-abertos/nbs` |
| `/tabelas/aliquotas/uniao?data=` | `/dados-abertos/aliquota-uniao` |
| `/tabelas/aliquotas/uf?codigoUf=43&data=` | `/dados-abertos/aliquota-uf` |
| `/tabelas/aliquotas/municipio?codigoMunicipio=4314902&data=` | `/dados-abertos/aliquota-municipio` |

Alíquotas de referência só existem para 2026; em 2027+ a Receita responde 404.

## Verificação

```powershell
npm test
npm run build
```

