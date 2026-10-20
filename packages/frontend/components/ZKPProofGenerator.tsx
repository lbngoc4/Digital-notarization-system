'use client';
import { useState, useEffect } from 'react';
import { generateAgeProof, ZKProofResult } from '@/lib/zkp';
import { useVC } from '@/contexts/VCContext';
import { motion } from 'framer-motion';
import { Fingerprint, CheckCircle, Shield, AlertCircle, Loader2 } from 'lucide-react';

interface ZKPProofGeneratorProps {
  onProofGenerated: (proof: ZKProofResult) => void;
}

export function ZKPProofGenerator({ onProofGenerated }: ZKPProofGeneratorProps) {
  const { credential, citizenInfo } = useVC();
  const [status, setStatus] = useState<'idle' | 'generating' | 'success' | 'error'>('idle');
  const [currentStep, setCurrentStep] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<ZKProofResult | null>(null);

  const steps = [
    'Initializing Groth16 Prover',
    'Computing Poseidon Hash Commitments',
    'Generating Witness from Circuit',
    'Creating Cryptographic Proof',
    'Verifying Proof Locally'
  ];

  const handleGenerate = async () => {
    if (!citizenInfo) return;
    
    setStatus('generating');
    setCurrentStep(0);
    setErrorMsg('');
    
    try {
      // Simulate steps for UI
      for (let i = 0; i < steps.length; i++) {
        setCurrentStep(i);
        await new Promise(r => setTimeout(r, 600)); // Fake delay for UX
      }
      
      const proofResult = await generateAgeProof(citizenInfo.citizenId, citizenInfo.birthYear);
      
      setResult(proofResult);
      setStatus('success');
      onProofGenerated(proofResult);
      
    } catch (error: any) {
      setStatus('error');
      setErrorMsg(error.message || 'Failed to generate proof');
    }
  };

  return (
    <div className="glass-card rounded-2xl p-6 border border-border-default">
      <div className="flex items-center gap-3 mb-6">
        <div className="p-2 bg-accent-primary/10 rounded-lg text-accent-primary">
          <Fingerprint className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-lg font-bold">Zero-Knowledge Proof</h3>
          <p className="text-sm text-text-secondary">Prove your age without revealing your identity or birth date.</p>
        </div>
      </div>

      {status === 'idle' && (
        <div className="text-center py-6">
          <Shield className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <p className="text-sm text-text-secondary mb-6">
            Circuit will verify: <code className="bg-primary-bg px-2 py-1 rounded">current_year - birth_year {'>='} 18</code>
          </p>
          <button onClick={handleGenerate} className="btn-primary w-full max-w-xs">
            Generate ZKP Proof
          </button>
        </div>
      )}

      {status === 'generating' && (
        <div className="py-6">
          <div className="flex items-center justify-center mb-6">
            <div className="relative">
              <Loader2 className="w-12 h-12 text-accent-primary animate-spin" />
              <Shield className="w-5 h-5 text-accent-secondary absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" />
            </div>
          </div>
          
          <div className="space-y-3">
            {steps.map((step, i) => (
              <div key={i} className={`flex items-center gap-3 text-sm transition-all duration-300 ${
                i < currentStep ? 'text-status-success' : i === currentStep ? 'text-white' : 'text-slate-600'
              }`}>
                {i < currentStep ? (
                  <CheckCircle className="w-4 h-4" />
                ) : i === currentStep ? (
                  <Loader2 className="w-4 h-4 animate-spin text-accent-primary" />
                ) : (
                  <div className="w-4 h-4 rounded-full border border-slate-700" />
                )}
                <span className={i === currentStep ? 'font-medium animate-pulse' : ''}>{step}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {status === 'success' && result && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <div className="p-4 bg-status-success/10 border border-status-success/30 rounded-xl flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-status-success shrink-0 mt-0.5" />
            <div>
              <h4 className="font-medium text-status-success">Proof Generated Successfully</h4>
              <p className="text-sm text-status-success/80 mt-1">This mathematical proof can be verified on-chain by the smart contract.</p>
            </div>
          </div>
          
          <div className="bg-primary-bg rounded-xl p-4 border border-border-default space-y-3 text-sm font-mono">
            <div>
              <span className="text-text-secondary block mb-1">Is Above 18:</span>
              <span className="text-status-success font-bold">{result.isAbove18 ? 'TRUE (1)' : 'FALSE (0)'}</span>
            </div>
            <div>
              <span className="text-text-secondary block mb-1">Commitment Hash:</span>
              <span className="text-accent-primary break-all">0x{result.citizenIdCommitmentHash.substring(0, 16)}...</span>
            </div>
          </div>
        </motion.div>
      )}

      {status === 'error' && (
        <div className="p-4 bg-status-error/10 border border-status-error/30 rounded-xl flex items-start gap-3 text-status-error">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <h4 className="font-medium">Generation Failed</h4>
            <p className="text-sm mt-1">{errorMsg}</p>
            <button onClick={() => setStatus('idle')} className="mt-3 text-sm underline font-medium">Try Again</button>
          </div>
        </div>
      )}
    </div>
  );
}
