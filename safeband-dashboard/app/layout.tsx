import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SafeBand | Central Médica',
  description: 'Dashboard de triagem SafeBand',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt">
      <body className="bg-slate-900 text-slate-200 antialiased">{children}</body>
    </html>
  );
}