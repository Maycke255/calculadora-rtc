'use client';

import { useEffect, useState } from 'react';
import { api, type Municipio, type Uf } from '@/lib/api';
import { anoDe, regrasDoAno, type Operacao } from '@/lib/nota';
import Campo from './Campo';

interface Props {
  operacao: Operacao;
  onChange: (operacao: Operacao) => void;
}

/** Dados da operação, comuns às duas abas: local, data e alíquotas simuladas (2027+). */
export default function CabecalhoOperacao({ operacao, onChange }: Props) {
  const [ufs, setUfs] = useState<Uf[]>([]);
  const [municipios, setMunicipios] = useState<Municipio[]>([]);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    api.ufs()
      .then((lista) => setUfs([...lista].sort((a, b) => a.sigla.localeCompare(b.sigla))))
      .catch((e: Error) => setErro(e.message));
  }, []);

  useEffect(() => {
    if (!operacao.uf) return;
    let ativo = true;
    api.municipios(operacao.uf)
      .then((lista) => { if (ativo) setMunicipios(lista); })
      .catch((e: Error) => { if (ativo) setErro(e.message); });
    return () => { ativo = false; };
  }, [operacao.uf]);

  const set = (campo: keyof Operacao) => (valor: string) => onChange({ ...operacao, [campo]: valor });
  const regras = regrasDoAno(anoDe(operacao.data));

  return (
    <section className="painel operacao">
      <h2>Operação</h2>
      {erro && <p className="alerta erro">{erro}</p>}
      <div className="grade">
        <label className="campo">
          <span>UF</span>
          <select value={operacao.uf} onChange={(e) => onChange({ ...operacao, uf: e.target.value, municipio: '' })}>
            {ufs.length === 0 && <option value={operacao.uf}>{operacao.uf}</option>}
            {ufs.map((uf) => <option key={uf.sigla} value={uf.sigla}>{uf.sigla} · {uf.nome}</option>)}
          </select>
        </label>
        <label className="campo largo">
          <span>Município</span>
          <select value={operacao.municipio} onChange={(e) => set('municipio')(e.target.value)}>
            <option value="">Selecione…</option>
            {municipios.map((m) => <option key={m.codigo} value={String(m.codigo)}>{m.nome}</option>)}
          </select>
        </label>
        <label className="campo">
          <span>Data do fato gerador</span>
          <input type="date" value={operacao.data} onChange={(e) => set('data')(e.target.value)} />
        </label>
      </div>

      {regras.exigeAliquotasNominais ? (
        <>
          <p className="alerta aviso">
            A partir de 2027 as alíquotas definitivas ainda não foram fixadas: informe as alíquotas que deseja simular.
            O resultado sairá marcado como simulado.
          </p>
          <div className="grade">
            <Campo rotulo="CBS (%)" valor={operacao.cbs} onChange={set('cbs')} decimal />
            <Campo rotulo="IBS estadual (%)" valor={operacao.ibsEstadual} onChange={set('ibsEstadual')} decimal />
            <Campo rotulo="IBS municipal (%)" valor={operacao.ibsMunicipal} onChange={set('ibsMunicipal')} decimal />
          </div>
        </>
      ) : (
        <p className="dica">Em 2026 a Receita aplica as alíquotas de teste (CBS 0,9% e IBS 0,1%).</p>
      )}
    </section>
  );
}
