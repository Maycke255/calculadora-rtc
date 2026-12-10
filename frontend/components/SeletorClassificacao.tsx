import type { Cst } from '@/lib/api';

interface Props {
  csts: Cst[];
  cst: string;
  cClassTrib: string;
  onChange: (valores: { cst: string; cClassTrib: string }) => void;
}

const resumir = (texto: string, limite = 90) => (texto.length > limite ? `${texto.slice(0, limite - 1)}…` : texto);

/**
 * CST e classificação tributária. A lista vem da Receita já filtrada pelo
 * documento da aba (NF-e ou NFS-e), então só aparecem códigos válidos para ele.
 */
export default function SeletorClassificacao({ csts, cst, cClassTrib, onChange }: Props) {
  const classificacoes = csts.find((c) => c.codigo === cst)?.classificacoesTributarias ?? [];
  const selecionada = classificacoes.find((c) => c.codigo === cClassTrib);

  return (
    <>
      <label className="campo largo">
        <span>CST</span>
        <select value={cst} onChange={(e) => onChange({ cst: e.target.value, cClassTrib: '' })} disabled={csts.length === 0}>
          <option value="">{csts.length === 0 ? 'Carregando…' : 'Selecione…'}</option>
          {csts.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {resumir(c.descricao, 70)}</option>)}
        </select>
      </label>
      <label className="campo largo">
        <span>Classificação tributária (cClassTrib)</span>
        <select value={cClassTrib} onChange={(e) => onChange({ cst, cClassTrib: e.target.value })} disabled={!cst}>
          <option value="">{cst ? 'Selecione…' : 'Escolha o CST primeiro'}</option>
          {classificacoes.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {resumir(c.descricao)}</option>)}
        </select>
        {selecionada && <small className="ajuda">{selecionada.descricao}</small>}
      </label>
    </>
  );
}
