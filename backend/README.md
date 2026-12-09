# Backend RTC

Backend Express que valida a operação recebida pelo frontend e encaminha o
cálculo à API local da Receita Federal.

## Requisitos

- Node.js 24 ou superior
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

## Verificação

```powershell
npm test
npm run build
```

