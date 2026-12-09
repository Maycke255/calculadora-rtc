# Continuidade — Calculadora RTC

Resumo do estado do projeto para retomar o trabalho amanhã. O escopo e as
regras de negócio originais estão em [calculadora-rtc-briefing.md](./calculadora-rtc-briefing.md).

## O que foi feito

### 1. API oficial da Receita

- Repositório clonado em `calculadora-rtc-regime-regular/` (versão 1.7.3).
- Java 25 instalado em `C:\Program Files\Microsoft\jdk-25.0.5.103-hotspot`.
- Banco SQLite criado e atualizado com 74 migrações, até V0074.
- A porta 8080 já era usada pelo serviço `PEMHTTPD-x64` (Apache do EDB/PostgreSQL).
  Para não interrompê-lo, a API RTC foi iniciada com override para usar a porta
  8081.
- A API iniciou em perfil `offline`. Swagger: `http://localhost:8081/api/swagger-ui.html`.
- Última verificação: API ativa na porta 8081; o backend não está rodando.

Para iniciar a API novamente no PowerShell, se ela tiver parado:

```powershell
Set-Location 'C:\Users\mayck\Desktop\Calculadora-regime-trib\calculadora-rtc-regime-regular'
$env:JAVA_HOME='C:\Program Files\Microsoft\jdk-25.0.5.103-hotspot'
$env:Path="$env:JAVA_HOME\bin;$env:Path"
.\mvnw.cmd spring-boot:run '-Dspring-boot.run.profiles=offline' '-Dspring-boot.run.arguments=--server.port=8081'
```

### 2. Backend Express/TypeScript

Criado em `backend/`; veja [backend/README.md](./backend/README.md) para detalhes.

- `POST /calculo`: valida a operação, cria `id` e `versao`, atribui número a
  itens sem `numero` e encaminha para
  `POST /observabilidade/regime-geral` da API RTC.
- Valida `aliquotasNominais`: obrigatórias a partir de 2027 e proibidas antes.
- Devolve a resposta da Receita sem recalcular valores e repassa
  `x-warning-dados-simulados`.
- `GET /health` disponível para verificar o backend.
- Configuração padrão: backend em `3001`, API RTC em `8081` e frontend permitido
  em `http://localhost:3000`. Os valores podem ser alterados em `backend/.env`.
- Dependências instaladas; auditoria `npm audit` sem vulnerabilidades.

Para iniciar o backend:

```powershell
Set-Location 'C:\Users\mayck\Desktop\Calculadora-regime-trib\backend'
npm run dev
```

## Verificações já executadas

No diretório `backend/`:

- `npm test` — 2 testes passaram.
- `npm run build` — TypeScript compilou sem erros.
- `npm audit` — 0 vulnerabilidades.
- Teste integrado do backend com a API local — HTTP 200, item em
  `CALCULO_SIMULADO` e aviso de dados simulados repassado.

O servidor temporário do backend foi encerrado após o teste; a API RTC continua
ativa na porta 8081.

## Próximos passos — seguindo o briefing

1. **Rotas de tabelas no backend:** implementar consultas para NCM,
   cClassTrib e alíquotas, encaminhando para os endpoints `dados-abertos` da
   Receita e aplicando cache em memória. Antes, confirmar os caminhos,
   parâmetros e formatos exatos na API/Swagger.
2. **Frontend Next.js/React/TypeScript:** criar formulário da operação (UF,
   município, data do fato gerador e itens) e tela de resultado item a item,
   incluindo estados, erros e totais.
3. **Depois do protótipo:** XML, base de cálculo unificada, integração com a
   API do Simples Nacional e DANFSe, conforme as prioridades do briefing.

## Observação sobre o workspace

Ainda não foi criado commit. O workspace contém os arquivos novos do backend,
este resumo e o clone local da API da Receita.
