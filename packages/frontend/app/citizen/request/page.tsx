'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useWallet } from '@/contexts/WalletContext';
import { useVC } from '@/contexts/VCContext';
import { StepIndicator } from '@/components/StepIndicator';
import { DocumentUploader } from '@/components/DocumentUploader';
import { ZKPProofGenerator } from '@/components/ZKPProofGenerator';
import { ZKProofResult } from '@/lib/zkp';
import { Wallet, Copy, CheckCircle2 } from 'lucide-react';

export default function RequestNotarization() {
  const router = useRouter();
  const { address, connect, connectDemoWallet, isConnecting, isDemoWallet } = useWallet();
  const { credential } = useVC();
  
  const [currentStep, setCurrentStep] = useState(1);
  const [documentData, setDocumentData] = useState<{file: File, docHash: string, documentType: string} | null>(null);
  const [proofData, setProofData] = useState<ZKProofResult | null>(null);
  const [roomId, setRoomId] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!credential) {
      router.push('/citizen/login');
    }
  }, [credential, router]);

  const steps = [
    { id: 1, label: 'Upload Doc' },
    { id: 2, label: 'Generate Proof' },
    { id: 3, label: 'Submit Request' }
  ];

  const handleUploadSuccess = (data: any) => {
    setDocumentData(data);
    setCurrentStep(2);
  };

  const handleProofGenerated = (proof: ZKProofResult) => {
    setProofData(proof);
    setTimeout(() => setCurrentStep(3), 1500); // Small delay to let user see success state
  };

  const handleSubmit = async () => {
    if (!address) {
      alert("Please connect your wallet first.");
      return;
    }
    
    setIsSubmitting(true);
    try {
      // Mock API call to backend to initiate request
      await new Promise(r => setTimeout(r, 2000));
      
      // Generate a random room ID for the video call
      const newRoomId = crypto.randomUUID().split('-')[0];
      setRoomId(newRoomId);
      
      // Save to localStorage so Notary Dashboard displays it immediately
      const newReq = {
        id: `req_${Date.now()}`,
        roomId: newRoomId,
        citizenDid: credential?.credentialSubject?.id || `did:citizen:${address.slice(0, 12)}`,
        docType: documentData?.documentType || 'Property Deed',
        docHash: documentData?.docHash || '0x3a4b...',
        status: 'pending',
        time: 'Just now'
      };

      try {
        const stored = JSON.parse(localStorage.getItem('notarization_requests') || '[]');
        localStorage.setItem('notarization_requests', JSON.stringify([newReq, ...stored]));
        if (typeof BroadcastChannel !== 'undefined') {
          const bc = new BroadcastChannel('notarization_channel');
          bc.postMessage({ type: 'NEW_REQUEST', request: newReq });
        }
      } catch (err) {
        console.error('Storage sync error:', err);
      }
      
      setCurrentStep(4); // Success step
    } catch (e) {
      console.error(e);
      alert("Failed to submit request");
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex-1 container mx-auto px-4 py-8 max-w-3xl">
      <h1 className="text-3xl font-bold mb-8 text-center">Request Notarization</h1>
      
      <StepIndicator steps={steps} currentStep={currentStep} />
      
      <div className="mt-8">
        {currentStep === 1 && (
          <DocumentUploader onUploadSuccess={handleUploadSuccess} />
        )}
        
        {currentStep === 2 && (
          <ZKPProofGenerator onProofGenerated={handleProofGenerated} />
        )}
        
        {currentStep === 3 && (
          <div className="glass-card rounded-2xl p-6 border border-border-default">
            <h3 className="text-xl font-bold mb-6">Review & Submit</h3>
            
            <div className="space-y-4 mb-8">
              <div className="bg-primary-bg rounded-xl p-4 border border-border-default flex justify-between items-center">
                <div>
                  <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Document</p>
                  <p className="font-medium text-white">{documentData?.documentType}</p>
                  <p className="text-xs text-slate-400 font-mono mt-1 w-64 truncate">{documentData?.docHash}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-status-success/20 flex items-center justify-center text-status-success">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
              
              <div className="bg-primary-bg rounded-xl p-4 border border-border-default flex justify-between items-center">
                <div>
                  <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Identity Proof</p>
                  <p className="font-medium text-white">Age ≥ 18 Verified (Zero-Knowledge)</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-status-success/20 flex items-center justify-center text-status-success">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
              </div>
            </div>
            
            {!address ? (
              <div className="bg-accent-primary/10 border border-accent-primary/30 rounded-xl p-6 flex flex-col items-center justify-center text-center">
                <Wallet className="w-8 h-8 text-accent-primary mb-2" />
                <p className="font-semibold text-white mb-1">Yêu cầu kết nối Ví Web3 (Wallet Required)</p>
                <p className="text-sm text-text-secondary mb-5">
                  Bạn có thể dùng ví MetaMask hoặc kết nối ngay bằng Demo Wallet để trải nghiệm không cần cài tiện ích.
                </p>
                <div className="w-full flex flex-col sm:flex-row gap-3">
                  <button onClick={connect} disabled={isConnecting} className="btn-primary flex-1 py-3 text-sm flex items-center justify-center gap-2">
                    <Wallet className="w-4 h-4" />
                    {isConnecting ? 'Đang kết nối...' : 'Connect MetaMask'}
                  </button>
                  <button onClick={connectDemoWallet} disabled={isConnecting} className="btn-secondary flex-1 py-3 text-sm flex items-center justify-center gap-2 border-accent-primary/40 hover:border-accent-primary bg-primary-card">
                    ⚡ Use Demo Wallet (Hardhat)
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-3 bg-primary-bg rounded-xl border border-border-default flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-400">Ví đang kết nối:</span>
                  <span className="text-accent-primary font-bold">{address} {isDemoWallet && '(Demo)'}</span>
                </div>
                <button 
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="btn-primary w-full py-4 text-lg"
                >
                  {isSubmitting ? 'Submitting to Blockchain...' : 'Initiate Notarization'}
                </button>
              </div>
            )}
          </div>
        )}

        {currentStep === 4 && (
          <div className="glass-card rounded-2xl p-8 border border-status-success/50 shadow-[0_0_30px_rgba(16,185,129,0.15)] text-center">
            <div className="w-20 h-20 bg-status-success/20 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle2 className="w-10 h-10 text-status-success" />
            </div>
            <h2 className="text-2xl font-bold mb-2">Request Submitted Successfully!</h2>
            <p className="text-text-secondary mb-8">Your request is now in the queue. A Notary Officer will join shortly.</p>
            
            <div className="bg-primary-bg border border-border-default rounded-xl p-6 mb-8 max-w-sm mx-auto">
              <p className="text-sm text-text-secondary uppercase tracking-wider mb-2">Your Room ID</p>
              <div className="text-4xl font-mono font-bold text-accent-primary tracking-widest mb-4">
                {roomId}
              </div>
              <button onClick={copyRoomId} className="btn-secondary w-full flex justify-center items-center gap-2">
                {copied ? <CheckCircle2 className="w-4 h-4 text-status-success" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied!' : 'Copy Room ID'}
              </button>
            </div>
            
            <button 
              onClick={() => router.push(`/citizen/room/${roomId}`)}
              className="btn-primary px-10 py-4 text-lg"
            >
              Join Video Call Session
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
