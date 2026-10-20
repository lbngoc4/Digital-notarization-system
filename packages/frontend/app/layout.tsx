import type { Metadata } from 'next';
import './globals.css';
import { WalletProvider } from '@/contexts/WalletContext';
import { VCProvider } from '@/contexts/VCContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import dynamic from 'next/dynamic';

export const metadata: Metadata = {
  title: 'BNeID Notary - Decentralized Digital Notarization',
  description: 'Decentralized Digital Notarization System using W3C Verifiable Credentials and Zero-Knowledge Proofs',
};

// Header is a client component that uses wallet context
const Header = dynamic(() => import('@/components/Header'), { ssr: false });

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen mesh-bg flex flex-col">
        <ThemeProvider>
          <WalletProvider>
            <VCProvider>
              <Header />
              <main className="flex-1 flex flex-col pt-20">
                {children}
              </main>
            </VCProvider>
          </WalletProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
