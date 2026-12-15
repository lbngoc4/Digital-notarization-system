'use client';
import { useWallet } from '@/contexts/WalletContext';
import { useTheme } from '@/contexts/ThemeContext';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useNotaryAuth } from '@/contexts/NotaryAuthContext';
import { clearAdmin, getStoredAdmin } from '@/lib/admin';
import { Shield, Wallet, Sun, Moon, LogOut, UserCheck } from 'lucide-react';

export default function Header() {
  const { address, isConnecting, connect, disconnect, isDemoWallet } = useWallet();
  const { theme, toggleTheme } = useTheme();
  const { notary, logout } = useNotaryAuth();
  const pathname = usePathname();
  const router = useRouter();
  const onNotaryArea = pathname?.startsWith('/notary');
  const onAdminArea = pathname?.startsWith('/admin');
  const adminSession = onAdminArea ? getStoredAdmin() : null;

  const shortAddress = (addr: string) => `${addr.substring(0, 6)}…${addr.substring(addr.length - 4)}`;

  const navLink = 'text-sm font-medium text-text-secondary hover:text-text-primary transition-colors';

  return (
    <header className="fixed top-0 w-full z-50 bg-primary-card border-b border-border-default h-16">
      <div className="container mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-accent-primary flex items-center justify-center">
            <Shield className="w-5 h-5" style={{ color: 'var(--on-accent)' }} />
          </div>
          <span className="font-bold text-lg text-text-primary">
            BNeID <span className="text-accent-primary">Notary</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          <Link href="/citizen/login" className={navLink}>For citizens</Link>
          <Link href="/notary/dashboard" className={navLink}>For notaries</Link>
          <Link href="/verify" className={navLink}>Verify a certificate</Link>
          <Link href="/admin/dashboard" className={navLink}>Administration</Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg border border-border-default text-text-secondary hover:text-text-primary hover:bg-primary-bg transition-colors"
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle light/dark mode"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {onAdminArea ? (
            adminSession && (
              <>
                <span className="hidden sm:flex items-center gap-2 px-3 py-2 text-sm">
                  <UserCheck className="w-4 h-4 text-accent-primary" />
                  <span className="font-medium text-text-primary">{adminSession.admin.name}</span>
                </span>
                <button onClick={() => { clearAdmin(); router.push('/admin/login'); }} className="btn-secondary text-sm py-2">
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </>
            )
          ) : onNotaryArea ? (
            notary && (
              <>
                <span className="hidden sm:flex items-center gap-2 px-3 py-2 text-sm">
                  <UserCheck className="w-4 h-4 text-accent-primary" />
                  <span className="font-medium text-text-primary">{notary.name}</span>
                </span>
                <button
                  onClick={() => { logout(); router.push('/notary/login'); }}
                  className="btn-secondary text-sm py-2"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </>
            )
          ) : address ? (
            <button
              onClick={disconnect}
              title="Click to disconnect your wallet"
              className="flex items-center gap-2 border border-border-default px-3 py-2 rounded-lg hover:bg-primary-bg transition-colors"
            >
              <Wallet className="w-4 h-4 text-accent-primary" />
              <span className="text-sm font-medium text-text-primary">
                {isDemoWallet ? 'Demo wallet ' : 'Wallet '}
                <span className="text-text-secondary">{shortAddress(address)}</span>
              </span>
            </button>
          ) : (
            <button onClick={connect} disabled={isConnecting} className="btn-primary text-sm py-2">
              <Wallet className="w-4 h-4" />
              {isConnecting ? 'Connecting…' : 'Connect wallet'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
