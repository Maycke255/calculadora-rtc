interface Props {
  rotulo: string;
  valor: string;
  onChange: (valor: string) => void;
  decimal?: boolean;
  placeholder?: string;
  largo?: boolean;
  maxLength?: number;
  onBlur?: () => void;
  ajuda?: React.ReactNode;
}

/** Campo de texto com rótulo. Números são digitados como texto (aceita vírgula). */
export default function Campo({ rotulo, valor, onChange, decimal, placeholder, largo, maxLength, onBlur, ajuda }: Props) {
  return (
    <label className={largo ? 'campo largo' : 'campo'}>
      <span>{rotulo}</span>
      <input
        type="text"
        inputMode={decimal ? 'decimal' : undefined}
        value={valor}
        placeholder={placeholder ?? (decimal ? '0,00' : undefined)}
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
      {ajuda && <small className="ajuda">{ajuda}</small>}
    </label>
  );
}
