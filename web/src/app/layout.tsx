import type { Metadata } from 'next';
import { Archivo, DM_Mono } from 'next/font/google';
import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import './globals.css';

const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-text' });
const mono = DM_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'ShowTape',
  description: 'A stress test of Ductape: a small tape shop, and what was measured while building it.',
};

/** The frame around every page. */
export default function RootLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <html lang="en" className={`${archivo.variable} ${mono.variable}`}>
      <body>
        <nav className="site-nav" aria-label="Site">
          <Link href="/store" className="brand">
            ShowTape
          </Link>
          <Link href="/store">Shop</Link>
          <Link href="/observatory">Observatory</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
