import type { Metadata } from 'next';
import './globals.css';
import { WalletProvider } from '@/contexts/WalletContext';
import { VCProvider } from '@/contexts/VCContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { NotaryAuthProvider } from '@/contexts/NotaryAuthContext';
import dynamic from 'next/dynamic';

export const metadata: Metadata = {
  title: 'BNeID Notary - Online Notarization',
  description: 'Online notarization: upload a document, meet a notary by video and receive an electronic certificate that anyone can look up.',
};

// Header is a client component that uses wallet context
const Header = dynamic(() => import('@/components/Header'), { ssr: false });

// Apply the saved theme before first paint to avoid a light/dark flash.
const themeScript = `try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen flex flex-col">
        <ThemeProvider>
          <WalletProvider>
            <VCProvider>
              <NotaryAuthProvider>
                <Header />
                <main className="flex-1 flex flex-col pt-16">
                  {children}
                </main>
              </NotaryAuthProvider>
            </VCProvider>
          </WalletProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
