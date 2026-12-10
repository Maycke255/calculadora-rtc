import { Suspense } from 'react';
import Calculadora from '@/components/Calculadora';

// A Calculadora usa a data de hoje como padrão; o Suspense permite isso na pré-renderização.
export default function Page() {
  return (
    <Suspense fallback={<main className="pagina"><p>Carregando…</p></main>}>
      <Calculadora />
    </Suspense>
  );
}
