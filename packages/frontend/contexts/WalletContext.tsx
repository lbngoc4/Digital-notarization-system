'use client';
import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { ethers } from 'ethers';

/**
 * The demo wallet embeds Hardhat's PUBLIC test key in the browser bundle. It exists only so the demo works without
 * MetaMask: on by default in development, off in production builds unless NEXT_PUBLIC_ENABLE_DEMO_WALLET=true.
 */
export const DEMO_WALLET_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_DEMO_WALLET !== undefined
    ? process.env.NEXT_PUBLIC_ENABLE_DEMO_WALLET === 'true'
    : process.env.NODE_ENV !== 'production';

interface WalletContextType {
  address: string | null;
  provider: ethers.BrowserProvider | ethers.JsonRpcProvider | null;
  signer: ethers.JsonRpcSigner | ethers.Wallet | null;
  chainId: number | null;
  isConnecting: boolean;
  isDemoWallet: boolean;
  demoWalletEnabled: boolean;
  connect: () => Promise<void>;
  connectDemoWallet: () => void;
  disconnect: () => void;
}

const WalletContext = createContext<WalletContextType>({
  address: null, provider: null, signer: null, chainId: null, isConnecting: false, isDemoWallet: false, demoWalletEnabled: DEMO_WALLET_ENABLED,
  connect: async () => {}, connectDemoWallet: () => {}, disconnect: () => {},
});

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [provider, setProvider] = useState<ethers.BrowserProvider | ethers.JsonRpcProvider | null>(null);
  const [signer, setSigner] = useState<ethers.JsonRpcSigner | ethers.Wallet | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isDemoWallet, setIsDemoWallet] = useState(false);

  const connectDemoWallet = useCallback(() => {
    if (!DEMO_WALLET_ENABLED) return;
    setIsConnecting(true);
    try {
      const demoAddress = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
      const _provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
      const _signer = new ethers.Wallet(
        '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
        _provider
      );
      setProvider(_provider);
      setSigner(_signer);
      setAddress(demoAddress);
      setChainId(31337);
      setIsDemoWallet(true);
      if (typeof window !== 'undefined') {
        localStorage.setItem('demo_wallet_connected', 'true');
      }
    } catch (error) {
      console.error('Failed to connect demo wallet:', error);
    } finally {
      setIsConnecting(false);
    }
  }, []);
  
  const connect = useCallback(async () => {
    if (typeof window === 'undefined' || !window.ethereum) {
      if (!DEMO_WALLET_ENABLED) {
        alert('No wallet found. Please install MetaMask to continue.');
        return;
      }
      const useDemo = confirm(
        'MetaMask is not installed in this browser.\n\nWould you like to continue with the demo wallet instead?'
      );
      if (useDemo) {
        connectDemoWallet();
      }
      return;
    }
    setIsConnecting(true);
    try {
      const _provider = new ethers.BrowserProvider(window.ethereum);
      await _provider.send('eth_requestAccounts', []);
      const _signer = await _provider.getSigner();
      const _address = await _signer.getAddress();
      const network = await _provider.getNetwork();
      setProvider(_provider);
      setSigner(_signer);
      setAddress(_address);
      setChainId(Number(network.chainId));
      setIsDemoWallet(false);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('demo_wallet_connected');
      }
    } catch (error) {
      console.error("Failed to connect wallet:", error);
    } finally {
      setIsConnecting(false);
    }
  }, [connectDemoWallet]);
  
  const disconnect = useCallback(() => {
    setAddress(null); setProvider(null); setSigner(null); setChainId(null); setIsDemoWallet(false);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('demo_wallet_connected');
    }
  }, []);
  
  // Auto-reconnect on page load
  useEffect(() => {
    if (typeof window !== 'undefined') {
      if (DEMO_WALLET_ENABLED && localStorage.getItem('demo_wallet_connected') === 'true') {
        connectDemoWallet();
      } else if (window.ethereum) {
        window.ethereum.request({ method: 'eth_accounts' }).then((accounts: string[]) => {
          if (accounts && accounts.length > 0) connect();
        }).catch(console.error);
      }
    }
  }, [connect, connectDemoWallet]);
  
  return (
    <WalletContext.Provider value={{ address, provider, signer, chainId, isConnecting, isDemoWallet, demoWalletEnabled: DEMO_WALLET_ENABLED, connect, connectDemoWallet, disconnect }}>
      {children}
    </WalletContext.Provider>
  );
}

export const useWallet = () => useContext(WalletContext);
