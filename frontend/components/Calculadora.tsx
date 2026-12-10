'use client';

import { useEffect, useState } from 'react';
import { api, ErroBackend, type Cst, type ResultadoCalculo, type TipoDocumento } from '@/lib/api';
import { hoje } from '@/lib/formato';
import {
  anoDe, montarPayload, novoProduto, novoServico, validarOperacao, validarProduto, validarServico,
  type ItemProdutoForm, type ItemServicoForm, type Operacao
} from '@/lib/nota';
import CabecalhoOperacao from './CabecalhoOperacao';
import ItemProduto from './ItemProduto';
import ItemServico from './ItemServico';
import ResultadoNota from './ResultadoNota';

const ABAS: Record<TipoDocumento, { titulo: string; documento: string; explicacao: string }> = {
  NFE: {
    titulo: 'Produtos',
    documento: 'NF-e · modelo 55',
    explicacao: 'Mercadorias com NCM, quantidade, unidade e valor unitário. Só aparecem as classificações tributárias válidas para NF-e.'
  },
  NFSE: {
    titulo: 'Serviços',
    documento: 'NFS-e · modelo 91',
    explicacao: 'Serviços com NBS e valor do serviço. Só aparecem as classificações tributárias válidas para NFS-e.'
  }
};

interface EstadoEnvio {
  carregando: boolean;
  erros: string[];
  resultado: ResultadoCalculo | null;
}

const envioInicial: EstadoEnvio = { carregando: false, erros: [], resultado: null };

export default function Calculadora() {
  const [aba, setAba] = useState<TipoDocumento>('NFE');
  const [operacao, setOperacao] = useState<Operacao>({
    uf: 'RS', municipio: '4314902', data: hoje(), cbs: '', ibsEstadual: '', ibsMunicipal: ''
  });
  const [produtos, setProdutos] = useState<ItemProdutoForm[]>(() => [novoProduto()]);
  const [servicos, setServicos] = useState<ItemServicoForm[]>(() => [novoServico()]);
  const [envios, setEnvios] = useState<Record<TipoDocumento, EstadoEnvio>>({ NFE: envioInicial, NFSE: envioInicial });

  // CSTs e classificações válidas para o documento da aba, na data da operação.
  const [csts, setCsts] = useState<Record<string, Cst[]>>({});
  const [erroCsts, setErroCsts] = useState<string | null>(null);
  const chaveCsts = `${aba}|${operacao.data}`;
  const dataValida = /^\d{4}-\d{2}-\d{2}$/.test(operacao.data);

  useEffect(() => {
    if (!dataValida || csts[chaveCsts]) return;
    let ativo = true;
    api.csts(operacao.data, aba)
      .then((lista) => { if (ativo) { setCsts((atual) => ({ ...atual, [chaveCsts]: lista })); setErroCsts(null); } })
      .catch((erro: Error) => { if (ativo) setErroCsts(erro.message); });
    return () => { ativo = false; };
  }, [aba, operacao.data, chaveCsts, dataValida, csts]);

  const listaCsts = csts[chaveCsts] ?? [];
  const ano = anoDe(operacao.data);
  const envio = envios[aba];

  const atualizarEnvio = (tipo: TipoDocumento, estado: Partial<EstadoEnvio>) =>
    setEnvios((atual) => ({ ...atual, [tipo]: { ...atual[tipo], ...estado } }));

  async function calcular() {
    const tipo = aba;
    const itens = tipo === 'NFE' ? produtos : servicos;
    const erros = [
      ...validarOperacao(operacao),
      ...itens.flatMap((item, index) => {
        const errosItem = tipo === 'NFE'
          ? validarProduto(item as ItemProdutoForm, ano)
          : validarServico(item as ItemServicoForm, ano);
        return errosItem.map((erro) => `Item ${index + 1}: ${erro}`);
      })
    ];

    if (erros.length > 0) {
      atualizarEnvio(tipo, { erros, resultado: null });
      return;
    }

    atualizarEnvio(tipo, { carregando: true, erros: [] });
    try {
      const resultado = await api.calcular(montarPayload(tipo, operacao, itens));
      atualizarEnvio(tipo, { carregando: false, resultado });
    } catch (erro) {
      const mensagens = erro instanceof ErroBackend && erro.detalhes.length > 0
        ? erro.detalhes.map((d) => `${traduzirCaminho(d.path)}: ${d.message}`)
        : [(erro as Error).message];
      atualizarEnvio(tipo, { carregando: false, erros: mensagens, resultado: null });
    }
  }

  return (
    <main className="pagina">
      <header className="topo">
        <h1>Calculadora RTC</h1>
        <p>Simulação de CBS, IBS e IS por nota fiscal, com o motor oficial da Receita Federal (regime regular).</p>
      </header>

      <CabecalhoOperacao operacao={operacao} onChange={setOperacao} />

      <div className="abas" role="tablist" aria-label="Tipo de documento">
        {(Object.keys(ABAS) as TipoDocumento[]).map((tipo) => (
          <button
            key={tipo}
            role="tab"
            type="button"
            aria-selected={aba === tipo}
            className={aba === tipo ? 'aba ativa' : 'aba'}
            onClick={() => setAba(tipo)}
          >
            <span className="aba-titulo">{ABAS[tipo].titulo}</span>
            <span className="aba-documento">{ABAS[tipo].documento}</span>
          </button>
        ))}
      </div>

      <section className="painel" role="tabpanel">
        <p className="explicacao">{ABAS[aba].explicacao}</p>
        {erroCsts && <p className="alerta erro">Não foi possível carregar as classificações tributárias: {erroCsts}</p>}

        {aba === 'NFE'
          ? produtos.map((item, index) => (
              <ItemProduto
                key={item.id}
                numero={index + 1}
                item={item}
                ano={ano}
                data={operacao.data}
                csts={listaCsts}
                onChange={(novo) => setProdutos((lista) => lista.map((i) => i.id === item.id ? novo : i))}
                onRemover={produtos.length > 1 ? () => setProdutos((lista) => lista.filter((i) => i.id !== item.id)) : undefined}
              />
            ))
          : servicos.map((item, index) => (
              <ItemServico
                key={item.id}
                numero={index + 1}
                item={item}
                ano={ano}
                data={operacao.data}
                csts={listaCsts}
                onChange={(novo) => setServicos((lista) => lista.map((i) => i.id === item.id ? novo : i))}
                onRemover={servicos.length > 1 ? () => setServicos((lista) => lista.filter((i) => i.id !== item.id)) : undefined}
              />
            ))}

        <div className="acoes">
          <button
            type="button"
            className="botao secundario"
            onClick={() => aba === 'NFE'
              ? setProdutos((lista) => [...lista, novoProduto()])
              : setServicos((lista) => [...lista, novoServico()])}
          >
            + Adicionar {aba === 'NFE' ? 'produto' : 'serviço'}
          </button>
          <button type="button" className="botao primario" onClick={calcular} disabled={envio.carregando}>
            {envio.carregando ? 'Calculando…' : 'Calcular nota'}
          </button>
        </div>

        {envio.erros.length > 0 && (
          <div className="alerta erro" role="alert">
            <strong>Corrija antes de calcular:</strong>
            <ul>{envio.erros.map((erro) => <li key={erro}>{erro}</li>)}</ul>
          </div>
        )}
      </section>

      {envio.resultado && <ResultadoNota resultado={envio.resultado} />}
    </main>
  );
}

/** "itens.0.ncm" → "Item 1 · ncm" */
function traduzirCaminho(caminho: string) {
  const partes = caminho.split('.');
  if (partes[0] === 'itens' && partes[1] !== undefined) {
    return `Item ${Number(partes[1]) + 1}${partes[2] ? ` · ${partes.slice(2).join('.')}` : ''}`;
  }
  return caminho || 'Nota';
}
