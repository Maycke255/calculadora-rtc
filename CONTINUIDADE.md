# Continuidade — Calculadora RTC

Resumo do estado do projeto para retomar o trabalho. O escopo e as regras de
negócio originais estão em [calculadora-rtc-briefing.md](./calculadora-rtc-briefing.md).

Pasta do projeto: `C:\Users\mayck\OneDrive\Desktop\calculadora-rtc`
(antes ficava em `C:\Users\mayck\Desktop\Calculadora-regime-trib`).

## O que foi feito

### 1. API oficial da Receita

- Repositório clonado em `calculadora-rtc-regime-regular/` (versão 1.7.3,
  última migração V0074). Fica fora do git (está no `.gitignore`).
- Requer Java 25 (Microsoft OpenJDK 25, `winget install Microsoft.OpenJDK.25`),
  instalado em `C:\Program Files\Microsoft\jdk-25.0.5.103-hotspot`.
- A porta 8080 pode estar ocupada pelo serviço `PEMHTTPD-x64` (Apache do
  EDB/PostgreSQL); por isso a API roda na porta 8081.
- Swagger: `http://localhost:8081/api/swagger-ui.html`.

Para gerar o banco (só na primeira vez, ou após atualizar o repositório) e subir a
API no PowerShell:

```powershell
Set-Location 'C:\Users\mayck\OneDrive\Desktop\calculadora-rtc\calculadora-rtc-regime-regular'
$env:JAVA_HOME='C:\Program Files\Microsoft\jdk-25.0.5.103-hotspot'
$env:Path="$env:JAVA_HOME\bin;$env:Path"
New-Item -ItemType Directory -Force .\calculadora\db
.\mvnw.cmd flyway:migrate '-Dflyway.configFiles=./flyway/flyway-pro.conf' --batch-mode --errors
.\mvnw.cmd spring-boot:run '-Dspring-boot.run.profiles=offline' '-Dspring-boot.run.arguments=--server.port=8081'
```

### 2. Backend Express/TypeScript

Criado em `backend/`; veja [backend/README.md](./backend/README.md) para detalhes.

- `POST /calculo`: valida a operação, cria `id` e `versao`, numera os itens e
  encaminha para `POST /observabilidade/regime-geral`. Valida
  `aliquotasNominais` (obrigatórias a partir de 2027, proibidas antes).
- `GET /tabelas/...`: UFs, municípios, CST, cClassTrib, NCM, NBS e alíquotas de
  referência, encaminhadas para `/dados-abertos` com cache em memória (1 hora,
  só respostas 2xx). Caminhos conferidos no `DadosAbertosController.java` da API.
- O header `x-warning-dados-simulados` é repassado e exposto ao navegador via
  CORS (`exposedHeaders`).
- **Resumo da nota (10/12/2026):** o item pode trazer `quantidade`,
  `valorUnitario`, `desconto`, `frete`, `seguro`, `outrasDespesas` e `descricao`.
  O backend calcula valor do item (quantidade × unitário) e base de cálculo, e
  devolve `resumoNota` com cada item e os totais da nota (produtos, descontos,
  valor da nota, base, CBS, IBS UF/Mun, IS, total de tributos). Tributos vêm da
  Receita, sem recálculo. A base ainda não desconta ICMS/PIS/Cofins/ISS da
  transição (a Receita aceita isso via `gComponentesBC` + `tpDoc` 55/65).
- Coleção do Postman em `backend/postman/calculadora-rtc.postman_collection.json`.
- `GET /health` para verificar o backend.
- Configuração padrão: backend em `3001`, API RTC em `8081`, frontend permitido
  em `http://localhost:3000`. Valores alteráveis em `backend/.env`.

Para iniciar o backend:

```powershell
Set-Location 'C:\Users\mayck\OneDrive\Desktop\calculadora-rtc\backend'
npm run dev
```

## Verificações já executadas

No diretório `backend/`: `npm test` (12 testes passaram), `npm run build` e
`npm audit` (0 vulnerabilidades).

Teste integrado com a API real (1.7.3, banco V0074, porta 8081) em 09/12/2026:
todas as rotas `/tabelas` responderam 200 com dados reais; alíquota da União
em 2027 retornou 404, como esperado; `POST /calculo` com o exemplo do briefing
retornou 200, itens em `CALCULO_SIMULADO` e o header `x-warning-dados-simulados`
repassado. Alíquotas de referência em 2026: União 0,9; RS 0,1; Porto Alegre 0.

Em 10/12/2026, nota com 3 itens (notebook 3 × 1.250 com frete 50 e desconto
100, arroz 20 × 5,49, pré-escola 1 × 1.200): produtos 5.059,80, nota 5.009,80,
base 5.009,80, CBS 37,62, IBS 4,18, tributos 41,80; todos os itens calculados.

## Próximos passos — seguindo o briefing

1. **Frontend Next.js/React/TypeScript:** formulário da operação (UF,
   município, data do fato gerador e itens), usando `/tabelas` para preencher
   UF/município/CST/cClassTrib, com quantidade e valor unitário por item, e
   tela de resultado no formato de nota (`resumoNota`): itens, erros e totais.
2. **Validar com o contador** o valor da nota com tributos (se CBS/IBS entram
   no total em 2026) e se a base deve descontar ICMS/PIS/Cofins/ISS.
3. **Depois do protótipo:** XML, base de cálculo unificada, integração com a
   API do Simples Nacional e DANFSe, conforme as prioridades do briefing.
