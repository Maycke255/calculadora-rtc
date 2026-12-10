import type { Cst } from '@/lib/api';
import { regrasDoAno, type ItemServicoForm } from '@/lib/nota';
import Campo from './Campo';
import CampoNomenclatura from './CampoNomenclatura';
import SeletorClassificacao from './SeletorClassificacao';

interface Props {
  numero: number;
  item: ItemServicoForm;
  ano: number;
  data: string;
  csts: Cst[];
  onChange: (item: ItemServicoForm) => void;
  onRemover?: () => void;
}

/** Item da NFS-e: serviço com NBS e valor do serviço. Não tem NCM, quantidade nem frete. */
export default function ItemServico({ numero, item, ano, data, csts, onChange, onRemover }: Props) {
  const set = (campo: keyof ItemServicoForm) => (valor: string) => onChange({ ...item, [campo]: valor });
  const regras = regrasDoAno(ano);

  return (
    <fieldset className="item">
      <legend>Serviço {numero}</legend>
      {onRemover && <button type="button" className="remover" onClick={onRemover} aria-label={`Remover serviço ${numero}`}>Remover</button>}

      <div className="grade">
        <Campo rotulo="Descrição" valor={item.descricao} onChange={set('descricao')} largo maxLength={120} />
        <CampoNomenclatura tipo="nbs" valor={item.nbs} data={data} onChange={set('nbs')} />
        <SeletorClassificacao
          csts={csts}
          cst={item.cst}
          cClassTrib={item.cClassTrib}
          onChange={(valores) => onChange({ ...item, ...valores })}
        />
      </div>

      <div className="grade">
        <Campo rotulo="Valor do serviço (R$)" valor={item.valorServico} onChange={set('valorServico')} decimal />
        <Campo rotulo="Desconto incondicional (R$)" valor={item.desconto} onChange={set('desconto')} decimal />
        {regras.temIcmsIss && <Campo rotulo="Alíquota ISS (%)" valor={item.iss} onChange={set('iss')} decimal placeholder="0" />}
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
