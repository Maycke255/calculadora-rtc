import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Calculadora RTC',
  description: 'Simulação de CBS, IBS e IS por nota fiscal com a calculadora oficial da Receita Federal.'
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
