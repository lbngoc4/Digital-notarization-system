'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useRoomRequest } from '@/lib/useRoomRequest';
import { verifyByTokenId, getCitizenToken } from '@/lib/api';
import { useWallet } from '@/contexts/WalletContext';
import { useVC } from '@/contexts/VCContext';
import { VideoCall } from '@/components/VideoCall';
import { SBTCertificate } from '@/components/SBTCertificate';
import { ProgressList } from '@/components/ProgressList';
import { AlertTriangle } from 'lucide-react';

const STEPS = [
  { title: 'Request sent', desc: 'Your document and age confirmation have been received.' },
  { title: 'Video session with the notary', desc: 'The notary checks your identity and your document.' },
  { title: 'Notary signs', desc: 'The notary signs digitally to confirm the document.' },
  { title: 'Certificate issued', desc: 'Your electronic certificate has been issued to you.' },
];

export default function CitizenRoom() {
  const params = useParams();
  const roomId = params.roomId as string;
  const router = useRouter();
  const { address } = useWallet();
  const { holderDid } = useVC();

  // Same backend request the notary updates, polled so both sides show the same progress.
  const { request, notFound, unreachable, step } = useRoomRequest(roomId);
  const isCompleted = step >= 4;
  const [sbtData, setSbtData] = useState<any>(null);

  // Once finished, load the real certificate instead of showing placeholder data.
  useEffect(() => {
    if (!isCompleted || !request?.sbtTokenId || sbtData) return;
    verifyByTokenId(request.certificateNumber || request.sbtTokenId)
      .then((res) => {
        const rec = res.record || {};
        const ts = /^\d+$/.test(String(rec.digitalTimestamp))
          ? String(rec.digitalTimestamp)
          : String(Math.floor(new Date(rec.digitalTimestamp).getTime() / 1000));
        setSbtData({
          tokenId: String(res.tokenId ?? request.sbtTokenId),
          certificateNumber: res.certificateNumber ?? request.certificateNumber,
          docHash: rec.docHash,
          timestamp: ts,
          notaryDid: rec.notaryDid,
          documentType: rec.documentType,
        });
      })
      .catch(() => {});
  }, [isCompleted, request?.sbtTokenId, sbtData]);

  const problem = notFound
    ? 'No notarization request is linked to this room. Please check the room code or send a new request.'
    : unreachable
      ? 'Cannot reach the server. This page will retry automatically.'
      : '';

  return (
    <div className="flex-1 container mx-auto px-4 py-8 flex flex-col lg:flex-row gap-6">
      {/* Main area */}
      <div className="flex-1 glass-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border-default flex flex-wrap justify-between items-center gap-2">
          <h1 className="font-bold text-lg">{isCompleted ? 'Notarization complete' : 'Online notarization room'}</h1>
          <span className="text-sm text-text-secondary">
            Room code: <span className="font-mono font-semibold text-text-primary">{roomId}</span>
          </span>
        </div>

        <div className="p-5">
          {!isCompleted ? (
            <>
              <VideoCall roomId={roomId} role="citizen" userAddress={address || ''} userDid={holderDid || ''} authToken={getCitizenToken(roomId)} />
              <p className="mt-5 text-sm text-text-secondary text-center">
                Keep this page open. When the notary joins the room, the call connects automatically.
              </p>
            </>
          ) : (
            <div className="flex justify-center py-4">
              {sbtData ? <SBTCertificate {...sbtData} /> : <p className="text-text-secondary">Loading certificate…</p>}
            </div>
          )}
        </div>
      </div>

      {/* Progress */}
      <aside className="w-full lg:w-80 space-y-4">
        <div className="glass-card rounded-xl p-5">
          <h2 className="font-bold mb-4">Your progress</h2>
          {problem && (
            <div role="alert" className="mb-4 flex gap-2 p-3 rounded-lg border border-status-warning/40 bg-status-warning/10 text-status-warning text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{problem}</span>
            </div>
          )}
          <ProgressList items={STEPS} done={request ? step : 0} />
        </div>

        {isCompleted && (
          <div className="glass-card rounded-xl p-5 border-status-success/40">
            <h2 className="font-bold text-status-success mb-1">All done</h2>
            <p className="text-sm text-text-secondary mb-4">
              Your document has been notarized. You can save or print this certificate.
            </p>
            <button onClick={() => router.push('/citizen/wallet')} className="btn-primary w-full text-sm">
              Back to my profile
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
