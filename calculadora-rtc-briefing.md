# Briefing — Calculadora RTC (Regime Regular): Front → Back → API da Receita

> Contexto para o Claude Code. Projeto: interface própria para a calculadora da
> Reforma Tributária do Consumo (CBS / IBS / IS — LC 214/2025), usando a API
> oficial e open source da Receita Federal como motor de cálculo.

## 1. Objetivo

Montar um protótipo com três camadas:

```
[Front: Next.js/React + TS]  →  [Back: Node/Express + TS (proxy/BFF)]  →  [API RTC Regime Regular (Java, localhost:8080)]
```

- **Front**: formulário da operação (UF, município, data do fato gerador, itens) e
  exibição do resultado item a item + totais.
- **Back**: recebe o JSON do front, valida, chama a API da Receita
  servidor-a-servidor e devolve a resposta (tratada) ao front.
- **API da Receita**: roda localmente (perfil `offline`), sem autenticação.

## 2. Por que ter o backend no meio

- **CORS**: a API do regime regular liga `.cors(withDefaults())` no Spring Security,
  mas não define origens permitidas → o navegador deve bloquear chamada direta do front.
  Servidor-a-servidor não tem CORS.
- **Segurança**: a API não tem autenticação (`anyRequest().permitAll()`); não deve
  ficar exposta na internet. Só o nosso back fala com ela.
- **Liberdade**: cache das tabelas (NCM, cClassTrib), auth própria, adaptar o
  formato ao ERP da Arruda no futuro.

## 3. Subindo a API da Receita (pré-requisito)

Repositório: https://github.com/ReceitaFederal/calculadora-rtc-regime-regular
(licença MIT, versão 1.7.3 em 26/11/2026)

Requisitos: **Java 25** e Git. O Maven vem pelo wrapper (`mvnw`).

```bash
git clone https://github.com/ReceitaFederal/calculadora-rtc-regime-regular.git
cd calculadora-rtc-regime-regular

# 1) Gerar o banco SQLite (obrigatório — sem ele a API não sobe)
mkdir -p ./calculadora/db
./mvnw flyway:migrate -Dflyway.configFiles=./flyway/flyway-pro.conf --batch-mode --errors

# 2) Subir no perfil offline
./mvnw spring-boot:run -Dspring-boot.run.profiles=offline
```

Windows: usar `mvnw.cmd` e `"-Dspring-boot.run.profiles=offline"`.

- Base URL: `http://localhost:8080/api/calculadora`
- Swagger: `http://localhost:8080/api/swagger-ui.html`
- Alternativa: `./mvnw clean package` e `java -Dspring.profiles.active=offline -jar target/api-regime-geral.jar`
  (rodar a partir da raiz do projeto, para achar `./calculadora/db`).

## 4. Endpoints que vamos usar

Prefixo: `http://localhost:8080/api/calculadora`

| Uso | Método e rota |
|---|---|
| Cálculo (falha inteira no 1º erro, HTTP 422) | `POST /regime-geral` |
| **Cálculo com observabilidade** (erro por item, HTTP 200) — preferir no protótipo | `POST /observabilidade/regime-geral` |
| Descrição de código de erro | `GET /observabilidade/erros?codigo=REG-011` |
| Base de cálculo unificada NF-e/NFC-e | `POST /base-calculo/base-calculo-unificada` |
| Base de cálculo unificada NFS-e | `POST /base-calculo/base-calculo-unificada-nfse` |
| Gerar XML do grupo de tributação | `POST /xml/generate?tipo=nfe` (body = resposta do `/regime-geral`) |
| Validar XML contra XSD | `POST /xml/validate?tipo=nfe&subtipo=grupo` |
| CST / cClassTrib | `GET /dados-abertos/situacoes-tributarias/cbs-ibs`, `GET /dados-abertos/classificacoes-tributarias/...` |
| NCM / NBS | `GET /dados-abertos/ncm?ncm=...&data=AAAA-MM-DD`, `GET /dados-abertos/nbs` |
| Alíquotas de referência | `GET /dados-abertos/aliquota-uniao`, `/aliquota-uf?codigoUf=43&data=...`, `/aliquota-municipio` |
| Fundamentação legal | `GET /dados-abertos/fundamentacoes-legais?data=...` |

## 5. Contrato do cálculo (exemplo oficial resumido)

**Request** → `POST /observabilidade/regime-geral`

```json
{
  "id": "6194602ea71cbf9431c236de4409d920",
  "versao": "1.0.0",
  "dhFatoGerador": "2027-03-10T10:00:00-03:00",
  "municipio": 4314902,
  "uf": "RS",
  "itens": [
    {
      "numero": 1, "ncm": "10063021", "cst": "200", "cClassTrib": "200003",
      "baseCalculo": 100.00, "quantidade": 20, "unidade": "KG",
      "aliquotasNominais": { "cbs": 8.8, "ibsEstadual": 0.05, "ibsMunicipal": 0.05 }
    },
    {
      "numero": 3, "nbs": "122011200", "cst": "200", "cClassTrib": "200028",
      "baseCalculo": 1200.00,
      "aliquotasNominais": { "cbs": 8.8, "ibsEstadual": 0.05, "ibsMunicipal": 0.05 }
    }
  ]
}
```

- `municipio` = código IBGE (7 dígitos). Item de bem usa `ncm`; serviço usa `nbs`.
- Item com Imposto Seletivo leva também o objeto `impostoSeletivo` e
  `aliquotasNominais.impostoSeletivo` (ver `docs/exemplos.md` do repo).

**Response** (resumida)

```json
{
  "objetos": [
    {
      "nObj": 3,
      "estadoItem": "CALCULO_SIMULADO",
      "tribCalc": { "IBSCBS": { "CST": "200", "cClassTrib": "200028", "gIBSCBS": {
        "vBC": "1200.00",
        "gIBSUF":  { "pIBSUF": "0.05",  "gRed": { "pRedAliq": "60.00", "pAliqEfet": "0.02" }, "vIBSUF": "0.24" },
        "gIBSMun": { "pIBSMun": "0.05", "gRed": { "pRedAliq": "60.00", "pAliqEfet": "0.02" }, "vIBSMun": "0.24" },
        "vIBS": "0.48",
        "gCBS":    { "pCBS": "8.80",    "gRed": { "pRedAliq": "60.00", "pAliqEfet": "3.52" }, "vCBS": "42.24" }
      } } }
    },
    {
      "nObj": 4,
      "estadoItem": "INCONSISTENCIA_ENTRADA",
      "erros": [{ "code": "REG-011", "title": "NCM não vinculada", "pointer": "#/itens/3/ncm",
                  "detail": "NCM ... não vinculada à Classificação Tributária ..." }]
    }
  ],
  "total": { "tribCalc": {
    "ISTot": { "vIS": "15.00" },
    "IBSCBSTot": { "vBCIBSCBS": "1465.00", "gIBS": { "vIBS": "0.64" }, "gCBS": { "vCBS": "56.76" } }
  } }
}
```

## 6. Regras de negócio que o código precisa respeitar

- **Valores vêm como string** (`"42.24"`). No TS, tratar como string/decimal —
  não converter para `number` para fazer conta (usar `decimal.js` ou só exibir).
- **Observabilidade sempre retorna HTTP 200**: checar `estadoItem` de cada item:
  `CALCULADO`, `CALCULO_SIMULADO`, `INCONSISTENCIA_ENTRADA`, `NAO_IMPLEMENTADO`, `FALHA_TECNICA`.
- Totais somam **só os itens calculados**.
- **`aliquotasNominais`**: obrigatório a partir de 2027, **proibido** antes disso
  (em 2026 a API usa as alíquotas de referência). Com alíquota informada, o item sai
  `CALCULO_SIMULADO` e vem o header `x-warning-dados-simulados` — repassar ao front.
- Alíquotas de referência (`/dados-abertos/aliquota-*`) só existem para 2026;
  em 2027+ retornam 404.
- Usar `dhFatoGerador` (o campo `dataHoraEmissao` está obsoleto).
- Arredondamento mudou na 1.7.2: cada valor exibido é arredondado uma vez e os
  totais = soma dos valores exibidos. Não recalcular no front.
- `/xml/generate` recebe a resposta do `POST /regime-geral` (não a da observabilidade).

## 7. Estrutura sugerida do protótipo

```
rtc-app/
├── backend/                 # Node + Express + TypeScript
│   ├── src/
│   │   ├── server.ts        # Express, CORS liberado só para o front (ex.: http://localhost:3000)
│   │   ├── config.ts        # RTC_API_URL=http://localhost:8080/api/calculadora
│   │   ├── routes/
│   │   │   ├── calculo.ts   # POST /calculo  → POST {RTC}/observabilidade/regime-geral
│   │   │   └── tabelas.ts   # GET /ncm, /cclasstrib, /aliquotas → /dados-abertos/* (com cache)
│   │   ├── schemas/         # validação do body com zod
│   │   └── types/rtc.ts     # tipos do request/response da API
│   └── .env
└── frontend/                # Next.js + React + TypeScript
    └── app/
        ├── page.tsx         # formulário: UF, município, data, lista de itens
        └── resultado/       # tabela por item (estado, vBC, CBS, IBS UF/Mun, IS) + totais + erros
```

Fluxo:
1. Front envia `{ uf, municipio, dhFatoGerador, itens[] }` → `POST /calculo` no back.
2. Back valida (zod), gera `id`, monta o payload da Receita e chama a API (`fetch`).
3. Back devolve `objetos` + `total` + aviso de dados simulados (do header) ao front.
4. Front mostra os itens calculados, os itens com erro (`code`, `title`, `detail`) e os totais.

## 8. Ordem de execução (quando formos fazer)

1. Clonar e subir a API da Receita; testar o exemplo pelo Swagger ou `curl`.
2. Criar o backend Express com a rota `POST /calculo` e testar com o JSON do item 5.
3. Criar as rotas de tabelas (NCM, cClassTrib) com cache em memória.
4. Criar o front Next.js com o formulário e a tela de resultado.
5. (Depois) Geração e validação de XML; base de cálculo unificada; Simples Nacional
   (repo `calculadora-rtc-simples-nacional`, porta 8082) e DANFSe
   (repo `calculadora-rtc-gerador-danfse`, Go, aceita CORS `*`).

## 9. Observações

- Existe um ambiente hospedado pelo governo (`https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/...`),
  usado pelo modo offline só para checar a versão da base. É "piloto": não depender
  dele em produção; usar a API rodando localmente/servidor próprio.
- Mais exemplos: `docs/exemplos.md` no repositório da Receita.
