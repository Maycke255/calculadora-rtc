'use client';

import { useEffect, useState } from 'react';
import { api, descricaoNomenclatura } from '@/lib/api';
import { somenteDigitos } from '@/lib/nota';
import Campo from './Campo';

interface Props {
  tipo: 'ncm' | 'nbs';
  valor: string;
  data: string;
  onChange: (valor: string) => void;
}

const DIGITOS = { ncm: 8, nbs: 9 } as const;

/** NCM (produto) ou NBS (serviço), com a descrição consultada na Receita. */
export default function CampoNomenclatura({ tipo, valor, data, onChange }: Props) {
  const [consulta, setConsulta] = useState<{ chave: string; texto: string; erro: boolean } | null>(null);
  const digitos = DIGITOS[tipo];
  const completo = valor.length === digitos && /^\d{4}-\d{2}-\d{2}$/.test(data);
  const chave = `${valor}|${data}`;

  useEffect(() => {
    if (!completo) return;
    let ativo = true;
    const consultar = tipo === 'ncm' ? api.ncm : api.nbs;
    consultar(valor, data)
      .then((dados) => { if (ativo) setConsulta({ chave, texto: descricaoNomenclatura(dados), erro: false }); })
      .catch((e: Error) => { if (ativo) setConsulta({ chave, texto: e.message, erro: true }); });
    return () => { ativo = false; };
  }, [completo, tipo, valor, data, chave]);

  const atual = completo && consulta?.chave === chave ? consulta : null;

  return (
    <Campo
      rotulo={tipo === 'ncm' ? 'NCM' : 'NBS'}
      valor={valor}
      maxLength={digitos}
      placeholder={`${digitos} dígitos`}
      onChange={(texto) => onChange(somenteDigitos(texto))}
      ajuda={atual ? <span className={atual.erro ? 'texto-erro' : undefined}>{atual.texto}</span> : undefined}
    />
  );
}
