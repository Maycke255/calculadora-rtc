# Frontend RTC

Tela da Calculadora RTC em Next.js. Conversa só com o backend
(`http://localhost:3001` por padrão), nunca direto com a API da Receita.

## Executar

Requer o backend e a API RTC rodando.

```powershell
npm install
npm run dev      # desenvolvimento, em http://localhost:3000
# ou
npm run build
npm start        # versão de produção, em http://localhost:3000
```

Para outro endereço de backend, crie `.env.local` a partir de `.env.example`
(`NEXT_PUBLIC_BACKEND_URL`) e rode o build de novo.

## Como a tela funciona

- **Operação** (comum às duas abas): UF, município e data do fato gerador. A
  partir de 2027 aparecem as alíquotas de CBS e IBS a simular.
- **Aba Produtos (NF-e, modelo 55):** itens com NCM, quantidade, unidade, valor
  unitário, desconto, frete, seguro, outras despesas, IPI, ICMS-ST e alíquotas de
  ICMS, PIS e Cofins.
- **Aba Serviços (NFS-e, modelo 91):** itens com NBS, valor do serviço, desconto
  incondicional e alíquotas de ISS, PIS e Cofins.
- Campos fora da vigência somem: PIS/Cofins a partir de 2027; ICMS, ICMS-ST e
  ISS a partir de 2033.

### Travas entre produto e serviço

1. Cada aba só tem os campos do seu documento (a aba Serviços não tem NCM nem
   quantidade; a aba Produtos não tem NBS).
2. As listas de CST e cClassTrib vêm da Receita filtradas pelo documento
   (`/tabelas/cst?siglaDfe=NFE` ou `NFSE`).
3. O backend recusa campos do outro documento (`tipoDocumento`).
4. A Receita recusa classificação que não pertence ao documento (`REG-029`).

## Estrutura

- `app/page.tsx`: página única.
- `components/Calculadora.tsx`: abas, estado e envio do cálculo.
- `components/ItemProduto.tsx`, `ItemServico.tsx`: campos de cada tipo de item.
- `components/ResultadoNota.tsx`: resultado no formato de nota.
- `lib/nota.ts`: validação e montagem do envio ao backend.
- `lib/api.ts`: chamadas ao backend.
