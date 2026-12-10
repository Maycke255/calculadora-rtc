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

## Cálculo: `POST /calculo`

Recebe `{ tipoDocumento, uf, municipio, dhFatoGerador, itens }`, em que
`tipoDocumento` é `NFE` (produtos, modelo 55) ou `NFSE` (serviços, modelo
91). A data vale para as regras da transição e, a partir de 2027, cada item
precisa de `aliquotasNominais` (proibidas antes).

| Item de produto (`NFE`) | Item de serviço (`NFSE`) |
|---|---|
| `ncm` (8 dígitos), `quantidade`, `unidade`, `valorUnitario` | `nbs` (9 dígitos), `valorServico` |
| `desconto`, `frete`, `seguro`, `outrasDespesas` | `desconto` (incondicional) |
| `ipi` e `icmsSt` (valores) | — |
| `icms`, `pis`, `cofins`: `{ aliquota }` ou `{ valor }` | `iss`, `pis`, `cofins`: `{ aliquota }` ou `{ valor }` |

Os dois aceitam `cst`, `cClassTrib`, `descricao` e `numero`. Um item com
campos do outro tipo é recusado com mensagem indicando a aba certa. `baseCalculo`
e `gComponentesBC` nunca são aceitos: a base é sempre calculada. PIS e Cofins
são recusados a partir de 2027; ICMS, ICMS-ST e ISS, a partir de 2033.

### Como o backend calcula

Contas em `decimal.js`, arredondadas em 2 casas:

- produto: valor = quantidade × valor unitário; ICMS por alíquota sobre
  produto + frete + seguro + outras − desconto; PIS/Cofins por alíquota sobre a
  mesma base sem o ICMS (Lei 14.592/2023);
- serviço: ISS, PIS e Cofins por alíquota sobre serviço − desconto.

A **base de CBS/IBS** é da Receita, que aplica as exclusões da lei para o ano:

- NF-e: os componentes vão em `gComponentesBC` com `tpDoc` 55;
- NFS-e: a base vem antes de `POST /base-calculo/base-calculo-unificada-nfse`
  (não optante, operação comum) e vai como `baseCalculo` com `tpDoc` 91.

O `tpDoc` faz a Receita recusar classificação que não pertence ao documento
(`REG-029`).

### Resposta

A resposta da Receita (`objetos`, `total`) vem intacta, mais `resumoNota`:

- `itens`: valores do item, tributos atuais, base, estado, erros da Receita e
  CBS, IBS UF, IBS municipal, IBS e IS;
- `totais` da NF-e: `valorNota` = produtos − desconto + ICMS-ST + frete +
  seguro + outras + IPI; ICMS, PIS e Cofins aparecem à parte (estão no preço);
- `totais` da NFS-e: `valorNota` = serviços − desconto; ISS, PIS e Cofins à
  parte;
- CBS, IBS e IS **não** somam ao valor da nota; os totais deles vêm do `total`
  da Receita, que soma só os itens calculados;
- `itensCalculados` e `itensComErro`.

O header `x-warning-dados-simulados` é repassado.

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

