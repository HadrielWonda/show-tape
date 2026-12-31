import type { Metadata } from 'next';
import { Archivo, DM_Mono } from 'next/font/google';
import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import './globals.css';

const archivo = Archivo({ subsets: ['latin', 'latin-ext'], axes: ['wdth'], variable: '--font-text' });
const mono = DM_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'ShowTape',
  description: 'A live demo of Ductape: a small tape shop, and the jobs Ductape does behind its counter.',
};

/** The frame around every page. */
export default function RootLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <html lang="en" className={`${archivo.variable} ${mono.variable}`}>
      <body>
        <nav className="site-nav" aria-label="Site">
          <Link href="/" className="brand">
            ShowTape
          </Link>
          <Link href="/store">Shop</Link>
          <Link href="/#side-A">Live demos</Link>
        </nav>
        {children}
        <footer className="site-foot">
          <p>
            The Ductape calls are real. The payment and email companies are stand-ins on this computer, so no
            money moves and no mail is sent.
          </p>
          <Link href="/observatory">Test results, for engineers</Link>
        </footer>
      </body>
    </html>
  );
}
