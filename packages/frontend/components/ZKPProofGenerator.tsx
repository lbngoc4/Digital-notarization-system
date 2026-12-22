'use client';
import { useState } from 'react';
import { generateAgeProof, ZKProofResult } from '@/lib/zkp';
import { useVC } from '@/contexts/VCContext';
import { CheckCircle, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';

interface ZKPProofGeneratorProps {
  /** Wallet the proof is bound to. The certificate is issued to this address. */
  holderAddress: string;
  onProofGenerated: (proof: ZKProofResult) => void;
}

/**
 * Step 2 of the request: prove in zero knowledge that the issuer-attested birth year makes the citizen
 * at least 18, without revealing the birth year or ID number. Runs in the browser.
 */
export function ZKPProofGenerator({ holderAddress, onProofGenerated }: ZKPProofGeneratorProps) {
  const { zkAttestation, holderDid } = useVC();
  const [status, setStatus] = useState<'idle' | 'working' | 'success' | 'error'>('idle');
  const [stage, setStage] = useState<'loading' | 'proving'>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [detail, setDetail] = useState('');

  const handleGenerate = async () => {
    if (!zkAttestation?.didHash || !holderDid) {
      setStatus('error');
      setErrorMsg('Your identity data is out of date. Please sign in again to continue.');
      return;
    }

    setStatus('working');
    setErrorMsg('');
    setDetail('');

    try {
      const proofResult = await generateAgeProof({
        attestation: zkAttestation,
        holderDid,
        holderAddress,
        onStage: setStage,
      });
      setStatus('success');
      onProofGenerated(proofResult);
    } catch (error: any) {
      console.error(error);
      setDetail(String(error?.message || error).slice(0, 300));
      setStatus('error');
      setErrorMsg(
        /minimum age/i.test(error?.message || '')
          ? 'You are under 18, so you cannot send a notarization request.'
          : 'Your age could not be confirmed right now. Please try again.',
      );
    }
  };

  return (
    <div className="glass-card rounded-xl p-6">
      <h2 className="text-xl font-bold mb-1">Confirm your age</h2>
      <p className="text-text-secondary text-sm mb-6">
        Notarization requires you to be at least 18. A cryptographic proof is created on your device, so your birth date
        and ID number are never sent.
      </p>

      {status === 'idle' && (
        <div className="text-center py-4">
          <ShieldCheck className="w-12 h-12 text-accent-primary mx-auto mb-4" />
          <button onClick={handleGenerate} className="btn-primary px-8 py-3">Confirm my age</button>
        </div>
      )}

      {status === 'working' && (
        <div className="flex flex-col items-center py-6 gap-3 text-text-secondary" role="status">
          <Loader2 className="w-9 h-9 animate-spin text-accent-primary" />
          <p>{stage === 'loading' ? 'Preparing…' : 'Creating your proof on this device. This can take a few seconds…'}</p>
        </div>
      )}

      {status === 'success' && (
        <div role="status" className="p-4 bg-status-success/10 border border-status-success/30 rounded-lg flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-status-success shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-status-success">Your age is confirmed: over 18</p>
            <p className="text-sm text-text-secondary mt-1">Moving to the next step…</p>
          </div>
        </div>
      )}

      {status === 'error' && (
        <div role="alert" className="p-4 bg-status-error/10 border border-status-error/30 rounded-lg flex items-start gap-3 text-status-error">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Could not confirm</p>
            <p className="text-sm mt-1">{errorMsg}</p>
            {detail && <p className="text-xs mt-2 font-mono break-all opacity-80">Technical detail: {detail}</p>}
            <button onClick={() => setStatus('idle')} className="mt-3 text-sm underline font-medium">Try again</button>
          </div>
        </div>
      )}
    </div>
  );
}
