import { Fragment } from 'react';
import type { ItemResumo, ResultadoCalculo, Totais } from '@/lib/api';
import { ESTADOS_ITEM, moeda, numero } from '@/lib/formato';

interface Linha { rotulo: string; valor: string | undefined; destaque?: boolean; sinal?: '+' | '−' }

function Quadro({ titulo, nota, linhas }: { titulo: string; nota?: string; linhas: Linha[] }) {
  return (
    <div className="quadro">
      <h3>{titulo}</h3>
      {nota && <p className="dica">{nota}</p>}
      <dl>
        {linhas.map((linha) => (
          <div key={linha.rotulo} className={linha.destaque ? 'linha destaque' : 'linha'}>
            <dt>{linha.sinal && <span className="sinal">{linha.sinal}</span>}{linha.rotulo}</dt>
            <dd>{moeda(linha.valor)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Estado({ item }: { item: ItemResumo }) {
  const estado = item.estadoItem ? ESTADOS_ITEM[item.estadoItem] : undefined;
  return <span className={`selo ${estado?.tom ?? 'erro'}`}>{estado?.rotulo ?? item.estadoItem ?? 'Sem retorno'}</span>;
}

/** Resultado no formato de nota fiscal: itens, valores da nota e tributos. */
export default function ResultadoNota({ resultado }: { resultado: ResultadoCalculo }) {
  const { resumoNota, avisoDadosSimulados } = resultado;
  const produto = resumoNota.tipoDocumento === 'NFE';
  const t: Totais = resumoNota.totais;
  const colunas = produto ? 13 : 10;

  return (
    <section className="painel resultado">
      <h2>{produto ? 'NF-e · Produtos' : 'NFS-e · Serviços'}</h2>

      {avisoDadosSimulados && (
        <p className="alerta aviso">
          Resultado com dados simulados (alíquotas informadas por você, não oficiais). Código do aviso: {avisoDadosSimulados}.
        </p>
      )}
      {resumoNota.itensComErro > 0 && (
        <p className="alerta erro">
          {resumoNota.itensComErro} {resumoNota.itensComErro === 1 ? 'item não foi calculado' : 'itens não foram calculados'}.
          Os totais de CBS, IBS e IS somam apenas os itens calculados.
        </p>
      )}

      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr>
              <th>#</th>
              <th>Descrição</th>
              <th>{produto ? 'NCM' : 'NBS'}</th>
              <th>CST / cClassTrib</th>
              {produto && <><th className="num">Qtd.</th><th className="num">Vl. unit.</th></>}
              <th className="num">{produto ? 'Vl. produto' : 'Vl. serviço'}</th>
              <th className="num">Base CBS/IBS</th>
              <th className="num">CBS</th>
              <th className="num">IBS UF</th>
              <th className="num">IBS Mun.</th>
              {produto && <th className="num">IS</th>}
              <th>Situação</th>
            </tr>
          </thead>
          <tbody>
            {resumoNota.itens.map((item) => (
              <Fragment key={item.numero}>
                <tr>
                  <td>{item.numero}</td>
                  <td>{item.descricao ?? '—'}</td>
                  <td className="mono">{produto ? item.ncm : item.nbs}</td>
                  <td className="mono">{item.cst} / {item.cClassTrib}</td>
                  {produto && (
                    <>
                      <td className="num">{numero(item.quantidade)} {item.unidade}</td>
                      <td className="num">{moeda(item.valorUnitario)}</td>
                    </>
                  )}
                  <td className="num">{moeda(produto ? item.valorProduto : item.valorServico)}</td>
                  <td className="num">{moeda(item.baseCalculo)}</td>
                  <td className="num">{moeda(item.tributos?.cbs)}</td>
                  <td className="num">{moeda(item.tributos?.ibsUF)}</td>
                  <td className="num">{moeda(item.tributos?.ibsMun)}</td>
                  {produto && <td className="num">{moeda(item.tributos?.is)}</td>}
                  <td><Estado item={item} /></td>
                </tr>
                {item.erros.length > 0 && (
                  <tr className="linha-erro">
                    <td colSpan={colunas}>
                      {item.erros.map((erro, i) => (
                        <div key={i}><strong>{erro.code}</strong> {erro.title}: {erro.detail}</div>
                      ))}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="quadros">
        {produto ? (
          <Quadro
            titulo="Valores da nota"
            linhas={[
              { rotulo: 'Valor dos produtos', valor: t.valorProdutos },
              { rotulo: 'Desconto', valor: t.desconto, sinal: '−' },
              { rotulo: 'ICMS-ST', valor: t.icmsSt, sinal: '+' },
              { rotulo: 'Frete', valor: t.frete, sinal: '+' },
              { rotulo: 'Seguro', valor: t.seguro, sinal: '+' },
              { rotulo: 'Outras despesas', valor: t.outrasDespesas, sinal: '+' },
              { rotulo: 'IPI', valor: t.ipi, sinal: '+' },
              { rotulo: 'Valor total da nota', valor: t.valorNota, destaque: true }
            ]}
          />
        ) : (
          <Quadro
            titulo="Valores da nota"
            linhas={[
              { rotulo: 'Valor dos serviços', valor: t.valorServicos },
              { rotulo: 'Desconto incondicional', valor: t.desconto, sinal: '−' },
              { rotulo: 'Valor total da nota', valor: t.valorNota, destaque: true }
            ]}
          />
        )}

        <Quadro
          titulo="Tributos atuais"
          nota="Já embutidos no preço: não somam ao valor da nota. Saem da base da CBS/IBS, conforme a lei."
          linhas={produto
            ? [
                { rotulo: 'ICMS', valor: t.icms },
                { rotulo: 'PIS', valor: t.pis },
                { rotulo: 'Cofins', valor: t.cofins }
              ]
            : [
                { rotulo: 'ISS', valor: t.iss },
                { rotulo: 'PIS', valor: t.pis },
                { rotulo: 'Cofins', valor: t.cofins }
              ]}
        />

        <Quadro
          titulo="Reforma Tributária"
          nota="Calculados pela Receita Federal. Não somam ao valor da nota."
          linhas={[
            { rotulo: 'Base de cálculo CBS/IBS', valor: t.baseCalculo },
            { rotulo: 'CBS', valor: t.cbs },
            { rotulo: 'IBS estadual', valor: t.ibsUF },
            { rotulo: 'IBS municipal', valor: t.ibsMun },
            { rotulo: 'IBS total', valor: t.ibs },
            ...(produto ? [{ rotulo: 'Imposto Seletivo', valor: t.is }] : []),
            { rotulo: 'Total CBS + IBS' + (produto ? ' + IS' : ''), valor: t.totalCbsIbsIs, destaque: true }
          ]}
        />
      </div>
    </section>
  );
}
