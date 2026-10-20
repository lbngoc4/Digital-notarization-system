'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useWallet } from '@/contexts/WalletContext';
import { useVC } from '@/contexts/VCContext';
import { VideoCall } from '@/components/VideoCall';
import { SBTCertificate } from '@/components/SBTCertificate';
import { motion } from 'framer-motion';

export default function CitizenRoom() {
  const params = useParams();
  const roomId = params.roomId as string;
  const { address } = useWallet();
  const { holderDid } = useVC();
  
  const [sessionHash, setSessionHash] = useState<string | null>(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [mockSbtData, setMockSbtData] = useState<any>(null);

  // In a real app, this would be triggered by a socket event from the backend
  // when the notary mints the SBT
  const simulateCompletion = () => {
    setIsCompleted(true);
    setMockSbtData({
      tokenId: '1024',
      docHash: '0x3a4b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b',
      timestamp: Math.floor(Date.now() / 1000).toString(),
      notaryDid: 'did:notary:vnpt_ca_01',
      documentType: 'Property Deed'
    });
  };

  return (
    <div className="flex-1 container mx-auto px-4 py-8 flex flex-col lg:flex-row gap-6 h-[calc(100vh-80px)]">
      {/* Main Video Area */}
      <div className="flex-1 flex flex-col bg-primary-card/50 rounded-2xl border border-border-default overflow-hidden">
        <div className="p-4 border-b border-border-default bg-primary-card flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse"></div>
            <h2 className="font-bold">Notarization Session</h2>
          </div>
          <div className="bg-primary-bg px-3 py-1 rounded font-mono text-sm text-accent-primary">
            Room: {roomId}
          </div>
        </div>
        
        <div className="flex-1 p-4 flex flex-col justify-center items-center relative">
          {!isCompleted ? (
            <div className="w-full max-w-4xl">
              <VideoCall 
                roomId={roomId} 
                role="citizen" 
                userAddress={address || ''} 
                userDid={holderDid || ''}
                onSessionReady={(hash) => {
                  setSessionHash(hash);
                  // For demo purposes, auto-complete shortly after call ends
                  setTimeout(simulateCompletion, 3000);
                }}
              />
            </div>
          ) : (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }} 
              animate={{ opacity: 1, scale: 1 }}
              className="w-full flex justify-center py-10"
            >
              {mockSbtData && <SBTCertificate {...mockSbtData} />}
            </motion.div>
          )}
        </div>
      </div>

      {/* Sidebar */}
      <div className="w-full lg:w-80 flex flex-col gap-4">
        <div className="glass-card rounded-2xl p-5 border border-border-default">
          <h3 className="font-bold mb-4 uppercase text-xs tracking-wider text-text-secondary">Request Status</h3>
          
          <ul className="space-y-4">
            <li className="flex items-start gap-3">
              <div className="mt-0.5 w-5 h-5 rounded-full bg-status-success/20 text-status-success flex items-center justify-center text-xs border border-status-success/50">✓</div>
              <div>
                <p className="text-sm font-medium">Request Created</p>
                <p className="text-xs text-text-secondary">ZKP Verified</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-xs border ${sessionHash ? 'bg-status-success/20 text-status-success border-status-success/50' : 'bg-accent-primary/20 text-accent-primary border-accent-primary/50'}`}>
                {sessionHash ? '✓' : '2'}
              </div>
              <div>
                <p className="text-sm font-medium">Video Verification</p>
                <p className="text-xs text-text-secondary">{sessionHash ? 'Session recorded & hashed' : 'In progress...'}</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-xs border ${isCompleted ? 'bg-status-success/20 text-status-success border-status-success/50' : 'bg-primary-bg text-slate-500 border-slate-700'}`}>
                {isCompleted ? '✓' : '3'}
              </div>
              <div>
                <p className="text-sm font-medium">Notary Signature</p>
                <p className="text-xs text-text-secondary">{isCompleted ? 'Signed with CA' : 'Waiting for notary...'}</p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <div className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center text-xs border ${isCompleted ? 'bg-status-success/20 text-status-success border-status-success/50' : 'bg-primary-bg text-slate-500 border-slate-700'}`}>
                {isCompleted ? '✓' : '4'}
              </div>
              <div>
                <p className="text-sm font-medium">Mint SBT</p>
                <p className="text-xs text-text-secondary">{isCompleted ? 'Token minted on-chain' : 'Pending...'}</p>
              </div>
            </li>
          </ul>
        </div>
        
        {isCompleted && (
          <div className="glass-card rounded-2xl p-5 border border-status-success/30 bg-status-success/5">
            <h3 className="font-bold text-status-success mb-2">Process Complete</h3>
            <p className="text-sm text-text-secondary mb-4">Your document has been successfully notarized. The SBT is now in your wallet.</p>
            <button className="btn-primary w-full text-sm">Return to Dashboard</button>
          </div>
        )}
      </div>
    </div>
  );
}
