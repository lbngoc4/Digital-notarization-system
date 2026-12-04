'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useRequireNotary } from '@/lib/useRequireNotary';
import { useRoomRequest } from '@/lib/useRoomRequest';
import { recordVideoSession, submitCASignature, mintSBT, getStoredNotary, downloadRequestDocument } from '@/lib/api';
import { VideoCall } from '@/components/VideoCall';
import { docTypeLabel } from '@/lib/labels';
import { Loader2, AlertTriangle, CheckCircle2, User, FileText, BadgeCheck, Download } from 'lucide-react';

const shortId = (v?: string) => (v && v.length > 26 ? v.slice(0, 16) + '…' + v.slice(-6) : v || '—');

export default function NotaryRoom() {
  const params = useParams();
  const roomId = params.roomId as string;
  const router = useRouter();
  const { notary, ready } = useRequireNotary();

  // Backend is the source of truth: the citizen's room page polls the same request, so both stay in sync.
  const { request, notFound, unreachable, refresh, step: activeStep } = useRoomRequest(roomId);
  // The notary signs with the certificate their own CA issued to them; the server picks it from the sign-in
  const caProvider = notary?.caProvider || 'your CA';

  const [busy, setBusy] = useState<'' | 'video' | 'sign' | 'mint'>('');
  const [error, setError] = useState('');

  const run = async (kind: 'video' | 'sign' | 'mint', action: () => Promise<any>) => {
    setBusy(kind);
    setError('');
    try {
      await action();
      await refresh();
    } catch (err: any) {
      const raw = err?.response?.data?.message;
      const msg: string = Array.isArray(raw) ? raw.join(', ') : raw || '';
      console.error(msg || err);
      // 400s carry our own explanation (e.g. "session too short", "no recording received")
      setError(
        err?.response?.status === 400 && msg
          ? msg
          : err?.response
            ? 'This action could not be completed. Please try again.'
            : 'Cannot reach the server. Please try again.',
      );
    } finally {
      setBusy('');
    }
  };

  const handleRecord = () => run('video', () => recordVideoSession(request.id));
  const handleSign = () =>
    run('sign', () => submitCASignature(request.id));
  const handleMint = () => run('mint', () => mintSBT(request.id));

  // The document is stored encrypted; the server decrypts it for the notary on request
  const handleDownload = async () => {
    setError('');
    try {
      const blob = await downloadRequestDocument(request.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = request.docName || 'document';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('The document could not be downloaded. It may not have been uploaded yet.');
    }
  };

  if (!ready) return null; // redirecting to the sign-in page

  const problem = error
    ? error
    : unreachable
      ? 'Cannot reach the server.'
      : notFound
        ? 'No notarization request is linked to this room yet, so no action is possible. Please check the room code.'
        : '';

  const stepClass = (n: number) =>
    'relative pl-9 pb-7 border-l-2 ' + (activeStep > n ? 'border-status-success' : activeStep === n ? 'border-accent-primary' : 'border-border-default');
  const dotClass = (n: number) =>
    'absolute -left-[13px] top-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold border-2 ' +
    (activeStep > n
      ? 'bg-status-success border-status-success'
      : activeStep === n
        ? 'bg-primary-card border-accent-primary text-accent-primary'
        : 'bg-primary-card border-border-default text-text-secondary');
  const dotStyle = (n: number) => (activeStep > n ? { color: 'var(--on-accent)' } : undefined);

  return (
    <div className="flex-1 container mx-auto px-4 py-8 flex flex-col lg:flex-row gap-6">
      {/* Video + case info */}
      <div className="flex-1 glass-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-border-default flex flex-wrap justify-between items-center gap-2">
          <h1 className="font-bold text-lg">Notary workspace</h1>
          <span className="text-sm text-text-secondary">
            Room code: <span className="font-mono font-semibold text-text-primary">{roomId}</span>
          </span>
        </div>

        <div className="p-5">
          <VideoCall roomId={roomId} role="notary" userAddress={notary?.address || ''} userDid={notary?.did || ''} authToken={getStoredNotary()?.token} />

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-primary-bg rounded-lg p-4 border border-border-default">
              <p className="text-xs text-text-secondary flex items-center gap-1.5 mb-1"><User className="w-3.5 h-3.5" /> Citizen</p>
              <p className="text-sm font-medium truncate" title={request?.citizenDid}>{shortId(request?.citizenDid)}</p>
            </div>
            <div className="bg-primary-bg rounded-lg p-4 border border-border-default">
              <p className="text-xs text-text-secondary flex items-center gap-1.5 mb-1"><FileText className="w-3.5 h-3.5" /> Document type</p>
              <p className="text-sm font-medium">{docTypeLabel(request?.documentType)}</p>
              <button onClick={handleDownload} disabled={!request?.ipfsCid} className="mt-2 text-xs text-accent-primary hover:underline disabled:text-text-secondary disabled:no-underline flex items-center gap-1">
                <Download className="w-3 h-3" /> {request?.ipfsCid ? 'Download the document' : 'Document not uploaded yet'}
              </button>
            </div>
            <div className="bg-primary-bg rounded-lg p-4 border border-border-default">
              <p className="text-xs text-text-secondary flex items-center gap-1.5 mb-1"><BadgeCheck className="w-3.5 h-3.5" /> Age</p>
              <p className="text-sm font-medium">
                {request?.citizenIdCommitmentHash
                  ? <span className="text-status-success">Confirmed: over 18</span>
                  : <span className="text-text-secondary">{request ? 'Not confirmed' : '—'}</span>}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <aside className="w-full lg:w-96">
        <div className="glass-card rounded-xl overflow-hidden">
          <div className="p-5 border-b border-border-default">
            <h2 className="font-bold text-lg">Notarization steps</h2>
            <p className="text-sm text-text-secondary">Do them in order, from top to bottom.</p>
          </div>

          {problem && (
            <div role="alert" className="mx-5 mt-5 p-3 rounded-lg border border-status-warning/40 bg-status-warning/10 text-status-warning text-xs flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{problem}</span>
            </div>
          )}

          <div className="p-5 pl-7">
            {/* Step 1 */}
            <div className={stepClass(1)}>
              <div className={dotClass(1)} style={dotStyle(1)}>{activeStep > 1 ? '✓' : '1'}</div>
              <h3 className="font-semibold mb-1">Video session</h3>
              <p className="text-sm text-text-secondary mb-3">Check the citizen and the document, then finish the session.</p>
              {activeStep === 1 ? (
                <button onClick={handleRecord} disabled={busy !== '' || !request} className="btn-primary w-full text-sm">
                  {busy === 'video' ? <><Loader2 className="w-4 h-4 animate-spin" /> Processing…</> : 'Finish video session'}
                </button>
              ) : (
                <p className="text-sm text-status-success flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Video session finished</p>
              )}
            </div>

            {/* Step 2 */}
            <div className={stepClass(2)}>
              <div className={dotClass(2)} style={dotStyle(2)}>{activeStep > 2 ? '✓' : '2'}</div>
              <h3 className={'font-semibold mb-1 ' + (activeStep < 2 ? 'text-text-secondary' : '')}>Digital signature</h3>
              <p className="text-sm text-text-secondary mb-3">Sign the document with a digital signature from a certificate authority.</p>
              {activeStep === 2 && (
                <>
                  <p className="text-xs text-text-secondary mb-3">
                    Signed with the digital certificate issued to you by <span className="font-medium text-text-primary">{caProvider}</span>.
                    The signature covers this document and this video session.
                  </p>
                  <button onClick={handleSign} disabled={busy !== '' || !request} className="btn-primary w-full text-sm">
                    {busy === 'sign' ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing…</> : `Sign with ${caProvider} certificate`}
                  </button>
                </>
              )}
              {activeStep > 2 && (
                <p className="text-sm text-status-success flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> Signed</p>
              )}
            </div>

            {/* Step 3 */}
            <div className="relative pl-9">
              <div className={dotClass(3)} style={dotStyle(3)}>{activeStep > 3 ? '✓' : '3'}</div>
              <h3 className={'font-semibold mb-1 ' + (activeStep < 3 ? 'text-text-secondary' : '')}>Issue certificate</h3>
              <p className="text-sm text-text-secondary mb-3">Issue an electronic notarization certificate to the citizen.</p>
              {activeStep === 3 && (
                <button onClick={handleMint} disabled={busy !== '' || !request} className="btn-primary w-full text-sm">
                  {busy === 'mint' ? <><Loader2 className="w-4 h-4 animate-spin" /> Issuing certificate…</> : 'Issue certificate to citizen'}
                </button>
              )}
              {activeStep > 3 && (
                <div className="bg-status-success/10 border border-status-success/30 rounded-lg p-3">
                  <p className="text-status-success font-medium text-sm flex items-center gap-1.5 mb-1">
                    <CheckCircle2 className="w-4 h-4" /> Certificate No. {request?.certificateNumber || `#${request?.sbtTokenId}`} issued
                  </p>
                  <Link href={`/verify?q=${encodeURIComponent(request?.certificateNumber || request?.sbtTokenId || '')}`} className="text-xs text-accent-primary hover:underline">
                    Open the certificate lookup page
                  </Link>
                </div>
              )}
            </div>
          </div>

          {activeStep > 3 && (
            <div className="p-4 border-t border-border-default">
              <button onClick={() => router.push('/notary/dashboard')} className="btn-secondary w-full text-sm">
                Back to requests
              </button>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
