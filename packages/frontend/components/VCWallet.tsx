'use client';
import { useVC, VerifiableCredential } from '@/contexts/VCContext';
import { Shield, Copy, CheckCircle, Fingerprint, Calendar, MapPin } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState } from 'react';

export function VCWallet() {
  const { credential, holderDid, citizenInfo } = useVC();
  const [copied, setCopied] = useState(false);

  if (!credential) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(credential.proof.proofValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('vi-VN', {
      year: 'numeric', month: 'long', day: 'numeric'
    });
  };

  return (
    <motion.div 
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="glass-card rounded-2xl p-6 relative overflow-hidden border border-accent-primary/30 max-w-md w-full mx-auto"
    >
      {/* Background decoration */}
      <div className="absolute -top-20 -right-20 w-40 h-40 bg-accent-primary/20 rounded-full blur-3xl" />
      <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-accent-secondary/20 rounded-full blur-3xl" />
      
      <div className="relative z-10">
        <div className="flex justify-between items-start mb-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-red-600 to-yellow-500 flex items-center justify-center p-0.5">
              <div className="w-full h-full bg-primary-card rounded-full flex items-center justify-center">
                <span className="text-2xl">🇻🇳</span>
              </div>
            </div>
            <div>
              <h3 className="font-bold text-lg leading-tight">Căn cước Công dân</h3>
              <p className="text-xs text-text-secondary">Verifiable Credential</p>
            </div>
          </div>
          <span className="status-badge active bg-status-success/20 text-status-success border-status-success/30 flex items-center gap-1">
            <CheckCircle className="w-3 h-3" /> ACTIVE
          </span>
        </div>

        <div className="space-y-4 mb-6">
          <div>
            <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Full Name</p>
            <p className="font-bold text-lg">{credential.credentialSubject.fullName}</p>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Birth Year</p>
              <p className="font-medium flex items-center gap-2">
                {credential.credentialSubject.birthYear}
                {credential.credentialSubject.isAbove18 && (
                  <span className="text-[10px] bg-accent-primary/20 text-accent-primary px-2 py-0.5 rounded-full border border-accent-primary/30">
                    18+ Verified
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Nationality</p>
              <p className="font-medium">{credential.credentialSubject.nationality}</p>
            </div>
          </div>
          
          <div>
            <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Residence</p>
            <p className="font-medium flex items-center gap-2">
              <MapPin className="w-4 h-4 text-text-secondary" />
              {credential.credentialSubject.residenceProvince}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-border-default/50 space-y-2">
          <div className="flex justify-between text-xs">
            <span className="text-text-secondary">Issuer</span>
            <span className="font-medium">{credential.issuer.name}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-text-secondary">Issued</span>
            <span className="font-medium">{formatDate(credential.issuanceDate)}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span className="text-text-secondary">DID</span>
            <span className="font-mono text-accent-primary truncate max-w-[150px]">
              {holderDid}
            </span>
          </div>
        </div>

        <button 
          onClick={handleCopy}
          className="mt-6 w-full py-2 bg-primary-bg rounded-lg border border-border-default hover:border-accent-primary/50 transition-colors flex items-center justify-center gap-2 text-sm text-text-secondary hover:text-white group"
        >
          {copied ? <CheckCircle className="w-4 h-4 text-status-success" /> : <Copy className="w-4 h-4 group-hover:text-accent-primary" />}
          {copied ? 'Proof Copied!' : 'Copy Cryptographic Proof'}
        </button>
      </div>
    </motion.div>
  );
}
