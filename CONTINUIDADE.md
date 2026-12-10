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

- `POST /calculo`: recebe `tipoDocumento` `NFE` (produtos) ou `NFSE`
  (serviços). Produto: NCM, quantidade, unidade, valor unitário, desconto, frete,
  seguro, outras, IPI, ICMS-ST e ICMS/PIS/Cofins (alíquota ou valor). Serviço: NBS,
  valor do serviço, desconto e ISS/PIS/Cofins. Campos de um tipo são recusados no
  outro. A base de CBS/IBS é calculada pela Receita conforme a lei do ano (NF-e
  via `gComponentesBC` + `tpDoc` 55; NFS-e via `/base-calculo/base-calculo-unificada-nfse`
  + `tpDoc` 91). Devolve `resumoNota` com itens e totais; CBS/IBS/IS não somam ao
  valor da nota; ST, IPI, frete, seguro e outras somam; desconto subtrai.
- `GET /tabelas/...`: UFs, municípios, CST (com `siglaDfe` NFE/NFSE), cClassTrib,
  NCM, NBS e alíquotas de referência, encaminhadas para `/dados-abertos` com cache
  em memória (1 hora, só respostas 2xx).
- O header `x-warning-dados-simulados` é repassado e exposto ao navegador via
  CORS (`exposedHeaders`). Mensagens de validação em português.
- Coleção do Postman em `backend/postman/calculadora-rtc.postman_collection.json`.
- `GET /health` para verificar o backend.
- Configuração padrão: backend em `3001`, API RTC em `8081`, frontend permitido
  em `http://localhost:3000`. Valores alteráveis em `backend/.env`.

Para iniciar o backend:

```powershell
Set-Location 'C:\Users\mayck\OneDrive\Desktop\calculadora-rtc\backend'
npm run dev
```

### 3. Frontend Next.js

Criado em `frontend/` (Next.js 16.5, React 19); veja [frontend/README.md](./frontend/README.md).

- Página única com a operação (UF, município, data, alíquotas simuladas em 2027+)
  e duas abas: **Produtos (NF-e)** e **Serviços (NFS-e)**.
- Travas: cada aba só tem os campos do seu documento; listas de CST/cClassTrib
  filtradas pela Receita por documento; backend e Receita também recusam.
- Resultado no formato de nota: itens, erros da Receita, valores da nota,
  tributos atuais (informativos) e Reforma Tributária.

Para iniciar o frontend (com backend e API no ar):

```powershell
Set-Location 'C:\Users\mayck\OneDrive\Desktop\calculadora-rtc\frontend'
npm run dev
```

Abrir http://localhost:3000.

## Verificações já executadas

No diretório `backend/`: `npm test` (18 testes passaram), `npm run build` e
`npm audit` (0 vulnerabilidades).

Teste integrado com a API real (1.7.3, banco V0074, porta 8081) em 09/12/2026:
todas as rotas `/tabelas` responderam 200 com dados reais; alíquota da União
em 2027 retornou 404, como esperado; `POST /calculo` com o exemplo do briefing
retornou 200, itens em `CALCULO_SIMULADO` e o header `x-warning-dados-simulados`
repassado. Alíquotas de referência em 2026: União 0,9; RS 0,1; Porto Alegre 0.

Em 10/12/2026, nota com 3 itens (notebook 3 × 1.250 com frete 50 e desconto
100, arroz 20 × 5,49, pré-escola 1 × 1.200): produtos 5.059,80, nota 5.009,80,
base 5.009,80, CBS 37,62, IBS 4,18, tributos 41,80; todos os itens calculados.

Em 10/12/2026, depois das abas e deduções da lei (API real):
- NF-e: produto de R$ 260 com ICMS 18% (46,80), PIS 1,65% e Cofins 7,6% → base
  193,48 em 2026; em 2027 a base é 213,20 (só ICMS sai). ST e IPI somam na nota
  e não entram na base.
- NFS-e: serviço de R$ 1.200 com ISS 2%, PIS 0,65% e Cofins 3% → base 1.132,20.
- Classificação de produto (200003) em NFS-e → `REG-029` da Receita.
- Tela testada no Edge (modo automático): listas de cClassTrib diferentes por aba,
  totais corretos, validação de NBS, sem erros no console.

## Próximos passos — seguindo o briefing

1. **Teste com o contador** usando a tela. Pontos a confirmar: bases de ICMS e
   PIS/Cofins quando informados por alíquota (ICMS sobre produto + frete + seguro
   + outras − desconto, sem IPI; PIS/Cofins sem o ICMS); valor da NF-e a partir
   de 2027 (layout pode trazer total com IBS/CBS).
2. **Depois do protótipo:** XML, integração com a API do Simples Nacional e
   DANFSe, conforme as prioridades do briefing.
