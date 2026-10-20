'use client';
import { useWallet } from '@/contexts/WalletContext';
import { useTheme } from '@/contexts/ThemeContext';
import Link from 'next/link';
import { Shield, Wallet, Sun, Moon } from 'lucide-react';

export default function Header() {
  const { address, isConnecting, connect, disconnect, isDemoWallet } = useWallet();
  const { theme, toggleTheme } = useTheme();

  const formatAddress = (addr: string) => {
    return `${addr.substring(0, 6)}...${addr.substring(addr.length - 4)}${isDemoWallet ? ' (Demo)' : ''}`;
  };

  return (
    <header className="fixed top-0 w-full z-50 glass-card border-b border-border-default h-20">
      <div className="container mx-auto px-6 h-full flex items-center justify-between">
        <Link href="/" className="flex items-center gap-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-primary to-accent-secondary flex items-center justify-center shadow-lg shadow-accent-primary/20 group-hover:shadow-accent-primary/40 transition-all">
            <Shield className="text-white w-6 h-6" />
          </div>
          <span className="font-bold text-xl tracking-tight text-text-primary">
            BNeID <span className="gradient-text">Notary</span>
          </span>
        </Link>
        
        <nav className="hidden md:flex items-center gap-8">
          <Link href="/citizen/login" className="text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
            Citizen Portal
          </Link>
          <Link href="/notary/dashboard" className="text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
            Notary Portal
          </Link>
          <Link href="/verify" className="text-sm font-medium text-text-secondary hover:text-text-primary transition-colors">
            Verify
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          {/* Theme Switcher Toggle */}
          <button
            onClick={toggleTheme}
            className="p-2.5 rounded-xl border border-border-default bg-primary-card hover:bg-border-default transition-all text-text-secondary hover:text-text-primary shadow-sm"
            title={theme === 'dark' ? 'Chuyển sang Giao diện Sáng (Light Mode)' : 'Chuyển sang Giao diện Tối (Dark Mode)'}
            aria-label="Toggle theme"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400 animate-pulse-glow" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-600" />
            )}
          </button>

          {address ? (
            <button 
              onClick={disconnect}
              className="flex items-center gap-2 bg-primary-card border border-border-default px-4 py-2 rounded-lg hover:bg-border-default transition-all"
            >
              <Wallet className="w-4 h-4 text-accent-primary" />
              <span className="text-sm font-medium text-text-primary">{formatAddress(address)}</span>
            </button>
          ) : (
            <button 
              onClick={connect}
              disabled={isConnecting}
              className="btn-primary flex items-center gap-2 py-2 text-sm"
            >
              <Wallet className="w-4 h-4" />
              {isConnecting ? 'Connecting...' : 'Connect Wallet'}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
