import type { Cst } from '@/lib/api';
import { regrasDoAno, type ItemProdutoForm } from '@/lib/nota';
import Campo from './Campo';
import CampoNomenclatura from './CampoNomenclatura';
import SeletorClassificacao from './SeletorClassificacao';

interface Props {
  numero: number;
  item: ItemProdutoForm;
  ano: number;
  data: string;
  csts: Cst[];
  onChange: (item: ItemProdutoForm) => void;
  onRemover?: () => void;
}

/** Item da NF-e: produto com NCM, quantidade e valor unitário. Não tem campos de serviço. */
export default function ItemProduto({ numero, item, ano, data, csts, onChange, onRemover }: Props) {
  const set = (campo: keyof ItemProdutoForm) => (valor: string) => onChange({ ...item, [campo]: valor });
  const regras = regrasDoAno(ano);

  return (
    <fieldset className="item">
      <legend>Produto {numero}</legend>
      {onRemover && <button type="button" className="remover" onClick={onRemover} aria-label={`Remover produto ${numero}`}>Remover</button>}

      <div className="grade">
        <Campo rotulo="Descrição" valor={item.descricao} onChange={set('descricao')} largo maxLength={120} />
        <CampoNomenclatura tipo="ncm" valor={item.ncm} data={data} onChange={set('ncm')} />
        <SeletorClassificacao
          csts={csts}
          cst={item.cst}
          cClassTrib={item.cClassTrib}
          onChange={(valores) => onChange({ ...item, ...valores })}
        />
      </div>

      <div className="grade">
        <Campo rotulo="Quantidade" valor={item.quantidade} onChange={set('quantidade')} decimal placeholder="0" />
        <Campo rotulo="Unidade" valor={item.unidade} onChange={set('unidade')} maxLength={6} placeholder="UN" />
        <Campo rotulo="Valor unitário (R$)" valor={item.valorUnitario} onChange={set('valorUnitario')} decimal />
        <Campo rotulo="Desconto (R$)" valor={item.desconto} onChange={set('desconto')} decimal />
        <Campo rotulo="Frete (R$)" valor={item.frete} onChange={set('frete')} decimal />
        <Campo rotulo="Seguro (R$)" valor={item.seguro} onChange={set('seguro')} decimal />
        <Campo rotulo="Outras despesas (R$)" valor={item.outrasDespesas} onChange={set('outrasDespesas')} decimal />
      </div>

      <div className="grade tributos-atuais">
        <Campo rotulo="IPI (R$)" valor={item.ipi} onChange={set('ipi')} decimal />
        {regras.temIcmsIss && (
          <>
            <Campo rotulo="ICMS-ST (R$)" valor={item.icmsSt} onChange={set('icmsSt')} decimal />
            <Campo rotulo="Alíquota ICMS (%)" valor={item.icms} onChange={set('icms')} decimal placeholder="0" />
          </>
        )}
        {regras.temPisCofins && (
          <>
            <Campo rotulo="Alíquota PIS (%)" valor={item.pis} onChange={set('pis')} decimal placeholder="0" />
            <Campo rotulo="Alíquota Cofins (%)" valor={item.cofins} onChange={set('cofins')} decimal placeholder="0" />
          </>
        )}
      </div>
    </fieldset>
  );
}
