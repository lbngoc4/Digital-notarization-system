'use client';
import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { VideoCall } from '@/components/VideoCall';
import { ShieldCheck, Video, PenTool, Award, CheckCircle2, Loader2, Link as LinkIcon } from 'lucide-react';

export default function NotaryRoom() {
  const params = useParams();
  const roomId = params.roomId as string;
  const router = useRouter();
  
  const [sessionHash, setSessionHash] = useState<string | null>(null);
  const [activeStep, setActiveStep] = useState(1);
  const [caProvider, setCaProvider] = useState('VNPT-CA');
  
  const [isRecording, setIsRecording] = useState(false);
  const [isSigning, setIsSigning] = useState(false);
  const [isMinting, setIsMinting] = useState(false);
  
  const [txHash, setTxHash] = useState('');

  const handleRecord = async () => {
    setIsRecording(true);
    // Simulate backend call
    await new Promise(r => setTimeout(r, 1500));
    setSessionHash('0x9f8e7d6c5b4a3f2e1d0c9b8a7f6e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b0a');
    setIsRecording(false);
    setActiveStep(2);
  };

  const handleSign = async () => {
    setIsSigning(true);
    await new Promise(r => setTimeout(r, 2000));
    setIsSigning(false);
    setActiveStep(3);
  };

  const handleMint = async () => {
    setIsMinting(true);
    await new Promise(r => setTimeout(r, 2500));
    setTxHash('0xabc123def456...');
    setIsMinting(false);
    setActiveStep(4);
  };

  return (
    <div className="flex-1 container mx-auto px-4 py-8 flex flex-col lg:flex-row gap-6 h-[calc(100vh-80px)]">
      {/* Video Area */}
      <div className="flex-1 flex flex-col bg-primary-card/50 rounded-2xl border border-border-default overflow-hidden">
        <div className="p-4 border-b border-border-default bg-primary-card flex justify-between items-center">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-accent-primary" />
            <h2 className="font-bold">Notary Control Panel</h2>
          </div>
          <div className="bg-status-warning/20 text-status-warning px-3 py-1 rounded-full text-xs font-bold border border-status-warning/30">
            RECORDING REQUIRED
          </div>
        </div>
        
        <div className="flex-1 p-4">
          <VideoCall 
            roomId={roomId} 
            role="notary" 
            userAddress="0xNotary123" 
            userDid="did:notary:vnpt_ca_01"
            onSessionReady={setSessionHash}
          />
          
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="bg-primary-bg rounded-xl p-4 border border-border-default">
              <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Citizen ZKP Proof</p>
              <div className="flex items-center gap-2 text-status-success font-medium">
                <CheckCircle2 className="w-4 h-4" /> Validated (Age ≥ 18)
              </div>
            </div>
            <div className="bg-primary-bg rounded-xl p-4 border border-border-default">
              <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Document Type</p>
              <div className="font-medium">Property Deed</div>
            </div>
          </div>
        </div>
      </div>

      {/* Action Panel */}
      <div className="w-full lg:w-96 flex flex-col gap-4">
        <div className="glass-card rounded-2xl border border-border-default overflow-hidden flex flex-col h-full">
          <div className="p-5 border-b border-border-default bg-primary-bg/50">
            <h3 className="font-bold text-lg mb-1">Notarization Actions</h3>
            <p className="text-sm text-text-secondary">Complete all steps to finalize</p>
          </div>
          
          <div className="p-5 flex-1 space-y-6 overflow-y-auto">
            {/* Step 1 */}
            <div className={`relative pl-8 pb-6 border-l-2 ${activeStep > 1 ? 'border-status-success' : activeStep === 1 ? 'border-accent-primary' : 'border-slate-800'}`}>
              <div className={`absolute left-[-11px] top-0 w-5 h-5 rounded-full flex items-center justify-center text-xs ${activeStep > 1 ? 'bg-status-success text-white' : activeStep === 1 ? 'bg-accent-primary text-white' : 'bg-slate-800 text-slate-500'}`}>
                {activeStep > 1 ? '✓' : '1'}
              </div>
              <h4 className={`font-bold mb-2 ${activeStep === 1 ? 'text-white' : 'text-slate-400'}`}>Video Session</h4>
              <p className="text-sm text-text-secondary mb-3">Record session to generate cryptographic hash proof.</p>
              {activeStep === 1 ? (
                <button onClick={handleRecord} disabled={isRecording} className="btn-primary w-full py-2 flex justify-center items-center gap-2 text-sm">
                  {isRecording ? <><Loader2 className="w-4 h-4 animate-spin" /> Recording...</> : <><Video className="w-4 h-4" /> Finish & Generate Hash</>}
                </button>
              ) : (
                <div className="bg-primary-bg p-2 rounded text-xs font-mono text-slate-400 truncate border border-border-default">
                  Hash: {sessionHash}
                </div>
              )}
            </div>

            {/* Step 2 */}
            <div className={`relative pl-8 pb-6 border-l-2 ${activeStep > 2 ? 'border-status-success' : activeStep === 2 ? 'border-accent-primary' : 'border-slate-800'}`}>
              <div className={`absolute left-[-11px] top-0 w-5 h-5 rounded-full flex items-center justify-center text-xs ${activeStep > 2 ? 'bg-status-success text-white' : activeStep === 2 ? 'bg-accent-primary text-white' : 'bg-slate-800 text-slate-500'}`}>
                {activeStep > 2 ? '✓' : '2'}
              </div>
              <h4 className={`font-bold mb-2 ${activeStep === 2 ? 'text-white' : 'text-slate-400'}`}>Digital Signature</h4>
              <p className="text-sm text-text-secondary mb-3">Sign payload with government CA.</p>
              
              {activeStep === 2 && (
                <>
                  <select value={caProvider} onChange={e=>setCaProvider(e.target.value)} className="w-full bg-primary-bg border border-border-default rounded-lg px-3 py-2 text-sm mb-3">
                    <option>VNPT-CA</option>
                    <option>Viettel-CA</option>
                    <option>MISA-CA</option>
                  </select>
                  <button onClick={handleSign} disabled={isSigning} className="btn-primary w-full py-2 flex justify-center items-center gap-2 text-sm">
                    {isSigning ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing...</> : <><PenTool className="w-4 h-4" /> Sign with {caProvider}</>}
                  </button>
                </>
              )}
              {activeStep > 2 && (
                <div className="text-sm text-status-success flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Signed via {caProvider}
                </div>
              )}
            </div>

            {/* Step 3 */}
            <div className="relative pl-8">
              <div className={`absolute left-[-11px] top-0 w-5 h-5 rounded-full flex items-center justify-center text-xs ${activeStep > 3 ? 'bg-status-success text-white' : activeStep === 3 ? 'bg-accent-primary text-white' : 'bg-slate-800 text-slate-500'}`}>
                {activeStep > 3 ? '✓' : '3'}
              </div>
              <h4 className={`font-bold mb-2 ${activeStep === 3 ? 'text-white' : 'text-slate-400'}`}>Mint SBT</h4>
              <p className="text-sm text-text-secondary mb-3">Issue Soulbound Token to citizen.</p>
              
              {activeStep === 3 && (
                <button onClick={handleMint} disabled={isMinting} className="btn-primary w-full py-2 flex justify-center items-center gap-2 text-sm bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 border-none">
                  {isMinting ? <><Loader2 className="w-4 h-4 animate-spin" /> Minting to Chain...</> : <><Award className="w-4 h-4" /> Issue Certificate</>}
                </button>
              )}
              {activeStep > 3 && (
                <div className="bg-status-success/10 border border-status-success/30 rounded-lg p-3">
                  <p className="text-status-success font-medium text-sm flex items-center gap-1 mb-1">
                    <CheckCircle2 className="w-4 h-4" /> Successfully Minted
                  </p>
                  <a href="#" className="text-xs text-text-secondary hover:text-white flex items-center gap-1">
                    Tx: {txHash} <LinkIcon className="w-3 h-3" />
                  </a>
                </div>
              )}
            </div>
          </div>
          
          {activeStep > 3 && (
            <div className="p-4 border-t border-border-default bg-primary-bg">
              <button onClick={() => router.push('/notary/dashboard')} className="btn-secondary w-full py-2 text-sm">
                Return to Dashboard
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
