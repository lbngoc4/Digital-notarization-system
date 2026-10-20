'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useVC } from '@/contexts/VCContext';
import { VCWallet } from '@/components/VCWallet';
import { ArrowRight, LogOut, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { motion } from 'framer-motion';

export default function CitizenWallet() {
  const router = useRouter();
  const { credential, clearCredential } = useVC();

  useEffect(() => {
    if (!credential) {
      router.push('/citizen/login');
    }
  }, [credential, router]);

  if (!credential) return null;

  return (
    <div className="flex-1 container mx-auto px-4 py-12 flex flex-col items-center">
      <div className="w-full max-w-4xl text-center mb-10">
        <h1 className="text-3xl font-bold mb-4">Your Identity Wallet</h1>
        <p className="text-text-secondary max-w-2xl mx-auto">
          Your verifiable credential securely holds your identity information. 
          You can use it to generate Zero-Knowledge Proofs without revealing sensitive data.
        </p>
      </div>

      <div className="w-full max-w-md">
        <VCWallet />

        <div className="mt-8 space-y-4">
          <Link 
            href="/citizen/request" 
            className="btn-primary w-full py-4 text-lg flex items-center justify-center gap-2 group shadow-[0_0_20px_rgba(37,99,235,0.3)] hover:shadow-[0_0_30px_rgba(37,99,235,0.5)]"
          >
            Start Notarization Request
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </Link>
          
          <button 
            onClick={clearCredential}
            className="w-full py-3 bg-primary-card border border-border-default hover:bg-red-900/20 hover:text-red-400 hover:border-red-900/50 rounded-lg text-text-secondary transition-all flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Disconnect / Clear Wallet
          </button>
        </div>
      </div>
      
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5 }}
        className="mt-16 p-4 bg-accent-primary/5 border border-accent-primary/20 rounded-xl flex items-start gap-3 max-w-2xl text-sm text-accent-primary/80"
      >
        <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
        <p>
          <strong>Privacy Note:</strong> Your VC is stored locally on your device. 
          When you request notarization, only a cryptographic proof is sent to the network, 
          keeping your actual ID number and birth date strictly private.
        </p>
      </motion.div>
    </div>
  );
}
