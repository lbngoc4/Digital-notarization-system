'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useWallet } from '@/contexts/WalletContext';
import { useVC } from '@/contexts/VCContext';
import { VideoCall } from '@/components/VideoCall';
import { ProgressList } from '@/components/ProgressList';
import { QrCode } from '@/components/QrCode';
import {
  CaseView,
  downloadCaseDocument,
  getCase,
  getCaseAccess,
  getCaseByRoom,
  getCaseSigning,
  issueCaseCopy,
  submitCaseSignature,
  uploadSigningPhoto,
} from '@/lib/api';
import { apiMessage, caseStateLabel, roleLabel, shortAddr } from '@/lib/caseLabels';
import { AlertTriangle, Camera, CheckCircle2, Clock, Copy, Download, FileSignature, Loader2 } from 'lucide-react';

const STEPS = [
  { title: 'Everyone has joined', desc: 'Each party takes their seat with their own wallet and age proof.' },
  { title: 'Video check by the notary', desc: 'The notary meets each party separately.' },
  { title: 'Every party signs', desc: 'Each party reads the document and signs it with their own wallet.' },
  { title: 'Notary seals', desc: 'The notary signs over the document and the list of parties.' },
  { title: 'Certificate issued', desc: 'One certificate is issued for the whole case.' },
];

const stepOf = (c?: CaseView) => {
  if (!c) return 0;
  if (c.state === 'NOTARIZED_MINTED') return 5;
  if (c.state === 'SIGNED_CA') return 4;
  if (c.state === 'VIDEO_VERIFIED') return c.parties.every((p) => p.status === 'JOINED') ? 2 : 1;
  return c.parties.every((p) => p.status === 'JOINED') ? 1 : 0;
};

/** A party's page for one case: who has joined, the video check, reading and signing the document. */
export default function CasePage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const { address, signer, connect, connectDemoWallet, demoWalletEnabled } = useWallet();
  const { holderDid } = useVC();
  const [access, setAccess] = useState<{ token: string; roomId: string } | null | undefined>(undefined);
  const [view, setView] = useState<CaseView | null>(null);
  const [signing, setSigning] = useState<Awaited<ReturnType<typeof getCaseSigning>> | null>(null);
  const [error, setError] = useState('');
  const [copyNo, setCopyNo] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [readPages, setReadPages] = useState<boolean[]>([]);
  const alive = useRef(true);

  useEffect(() => setAccess(getCaseAccess(id)), [id]);

  const refresh = useCallback(async () => {
    if (!access) return;
    try {
      const c = await getCaseByRoom(id, access.roomId);
      if (!alive.current) return;
      setView(c);
      if (c.state === 'VIDEO_VERIFIED') setSigning(await getCaseSigning(id).catch(() => null));
    } catch {
      /* keep the last good view; the page retries */
    }
  }, [id, access]);

  useEffect(() => {
    alive.current = true;
    refresh();
    const t = setInterval(refresh, 3000);
    return () => { alive.current = false; clearInterval(t); };
  }, [refresh]);

  const readDocument = async () => {
    setError('');
    try {
      const blob = await downloadCaseDocument(id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = view?.docName || 'document';
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(apiMessage(e, 'The document could not be downloaded.'));
    }
  };

  const sendPhoto = async (file?: File) => {
    if (!file) return;
    setPhotoBusy(true);
    setError('');
    try {
      await uploadSigningPhoto(id, file);
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'The photo could not be saved. Please use a JPEG or PNG image under 3 MB.'));
    } finally {
      setPhotoBusy(false);
    }
  };

  const sign = async () => {
    if (!signing || !signer) return;
    setBusy(true);
    setError('');
    try {
      const { domain, types, message } = signing.typedData;
      const signature = await signer.signTypedData(domain, types, message);
      // Profiles that sign page by page: the wallet also signs the list of page hashes
      const pagesSignature = signing.pagesTypedData
        ? await signer.signTypedData(signing.pagesTypedData.domain, signing.pagesTypedData.types, signing.pagesTypedData.message)
        : undefined;
      await submitCaseSignature(id, signature, pagesSignature);
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'Your signature could not be recorded. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  if (access === undefined) return null;
  if (access === null) {
    return (
      <div className="flex-1 container mx-auto px-4 py-12 max-w-xl">
        <p>This browser has no access to this case. If you were invited, open the invitation link you were sent.</p>
        <Link href={`/citizen/case/${id}/join`} className="btn-primary inline-block mt-4">Open the invitation</Link>
      </div>
    );
  }

  const inviteUrl = typeof window !== 'undefined' ? `${window.location.origin}/citizen/case/${id}/join` : '';
  const open = view?.parties.some((p) => p.status === 'INVITED');
  const me = view?.parties.find((p) => p.position === view.room?.position);
  const done = view?.state === 'NOTARIZED_MINTED';
  const walletMatches = !!address && !!me && address.toLowerCase() === me.address.toLowerCase();

  return (
    <div className="flex-1 container mx-auto px-4 py-8 flex flex-col lg:flex-row gap-6">
      <div className="flex-1 space-y-6">
        <div className="glass-card rounded-xl p-5">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-1">
            <h1 className="font-bold text-lg">{view?.profile?.name.replace(/_/g, ' ').toLowerCase() ?? 'Notarization'} · {view?.docName}</h1>
            {me && <span className="text-sm text-text-secondary">You are: <strong>{roleLabel(view, me.role)}</strong></span>}
          </div>
          <p className="text-sm text-text-secondary">{view ? caseStateLabel(view.state) : 'Loading…'}</p>
          {view?.notice && (
            <p className="text-xs text-text-secondary mt-1">
              Public notice until {view.notice.endsAt ? new Date(view.notice.endsAt).toLocaleDateString('en-US') : '—'}. {view.notice.blocked ? `Waiting: ${view.notice.blocked}.` : 'Signing is open.'}{' '}
              <a href={`/notice/${view.id}`} className="underline">See the notice</a>
            </p>
          )}
          {view?.assetRef && <p className="text-xs text-text-secondary mt-1">Asset <span className="font-mono">{view.assetRef}</span> is locked for this case.</p>}
          {view?.rejected && (
            <div role="alert" className="mt-3 flex gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span>The notary refused this case: {view.rejectReason}</span>
            </div>
          )}
          {view?.expiresAt && <p className="text-xs text-text-secondary mt-1">Valid until {new Date(view.expiresAt).toLocaleDateString()}</p>}
        </div>

        <div className="glass-card rounded-xl p-5">
          <h2 className="font-bold mb-3">Parties</h2>
          <ul className="space-y-2">
            {view?.parties.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-2 text-sm">
                <span>{roleLabel(view, p.role)} <span className="font-mono text-xs text-text-secondary">{shortAddr(p.address)}</span>{p.position === me?.position ? ' (you)' : ''}</span>
                <span className={p.signed ? 'text-status-success flex items-center gap-1' : p.status === 'JOINED' ? 'text-accent-primary' : 'text-text-secondary flex items-center gap-1'}>
                  {p.signed ? <><CheckCircle2 className="w-4 h-4" /> signed</> : p.status === 'JOINED' ? 'joined' : <><Clock className="w-4 h-4" /> waiting to join</>}
                </span>
              </li>
            ))}
          </ul>
          {open && view?.state === 'INITIATED' && (
            <div className="mt-4 p-3 rounded-lg bg-primary-bg border border-border-default text-sm">
              <p className="mb-2">Send this link to the other parties. They must join with the wallet you invited:</p>
              <div className="flex gap-2 items-center">
                <code className="text-xs break-all flex-1">{inviteUrl}</code>
                <button onClick={() => { navigator.clipboard?.writeText(inviteUrl); setCopied(true); setTimeout(() => setCopied(false), 2000); }} className="btn-secondary text-xs px-3 py-1.5">
                  <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          )}
        </div>

        {view?.ipfsCid && (
          <div className="glass-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-bold">The document</p>
              <p className="text-xs font-mono text-text-secondary break-all">SHA-256 {view.docHash}</p>
            </div>
            <button onClick={readDocument} className="btn-secondary text-sm"><Download className="w-4 h-4" /> Download and read</button>
          </div>
        )}

        {view?.state === 'VIDEO_VERIFIED' && signing && (
          <div className="glass-card rounded-xl p-5">
            <h2 className="font-bold mb-2 flex items-center gap-2"><FileSignature className="w-5 h-5" /> Sign the document</h2>
            {signing.alreadySigned ? (
              <p className="text-status-success text-sm">You have signed. Waiting for the other parties and the notary.</p>
            ) : !signing.open ? (
              <p className="text-sm text-text-secondary">Signing opens once the document has been stored.</p>
            ) : !signing.yourTurn ? (
              <p className="text-sm text-text-secondary">It is not your turn yet: the parties before you sign first.</p>
            ) : !walletMatches ? (
              <div className="text-sm">
                <p className="mb-3">Connect the wallet you joined with ({shortAddr(me?.address)}) to sign.</p>
                <div className="flex gap-3">
                  <button onClick={connect} className="btn-primary">Connect MetaMask</button>
                  {demoWalletEnabled && <button onClick={connectDemoWallet} className="btn-secondary">Use demo wallet</button>}
                </div>
              </div>
            ) : (
              <>
                <div className="mb-4 p-3 rounded-lg border border-border-default text-sm">
                  <p className="mb-2 flex items-center gap-2"><Camera className="w-4 h-4" /> A photo of you signing is required. {signing.photoTaken ? <span className="text-status-success">Photo saved.</span> : null}</p>
                  <label className="btn-secondary text-sm inline-flex cursor-pointer">
                    {photoBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} {signing.photoTaken ? 'Take it again' : 'Take or choose a photo'}
                    <input type="file" accept="image/jpeg,image/png" capture="user" className="hidden" onChange={(e) => sendPhoto(e.target.files?.[0])} />
                  </label>
                </div>
                {signing.pages && (
                  <div className="mb-4 p-3 rounded-lg border border-border-default text-sm">
                    <p className="mb-2 font-medium">This document is signed page by page. Confirm each page you have read ({signing.pages.count} pages):</p>
                    <ul className="space-y-1">
                      {signing.pages.hashes.map((h, i) => (
                        <li key={h + i} className="flex items-center gap-2">
                          <input type="checkbox" id={`page-${i}`} checked={!!readPages[i]} onChange={(e) => setReadPages(signing.pages!.hashes.map((_, j) => (j === i ? e.target.checked : !!readPages[j])))} />
                          <label htmlFor={`page-${i}`}>Page {i + 1} <span className="font-mono text-xs text-text-secondary">{h.slice(0, 12)}…</span></label>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-text-secondary mt-2">Your wallet will ask for two signatures: the document, and the list of these pages.</p>
                  </div>
                )}
                <p className="text-sm text-text-secondary mb-3">
                  By signing you confirm that you have read the document with fingerprint <span className="font-mono">{view.docHash.slice(0, 12)}…</span>.
                  Your wallet signs this fingerprint; nothing else.
                </p>
                <button onClick={sign} disabled={busy || !signing.photoTaken || (!!signing.pages && !signing.pages.hashes.every((_, i) => readPages[i]))} className="btn-primary w-full py-3">
                  {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing…</> : 'Sign with my wallet'}
                </button>
              </>
            )}
          </div>
        )}

        {error && (
          <div role="alert" className="flex gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span>{error}</span>
          </div>
        )}

        {view?.state === 'INITIATED' && (
          <div className="glass-card rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-border-default text-sm">
              Your video check with the notary (your own room: <span className="font-mono">{access.roomId}</span>)
            </div>
            <div className="p-5">
              <VideoCall roomId={access.roomId} role="citizen" userAddress={address || ''} userDid={holderDid || ''} authToken={access.token} />
              <p className="mt-4 text-sm text-text-secondary text-center">Keep this page open. When the notary joins your room, the call connects.</p>
            </div>
          </div>
        )}

        {done && (
          <div className="glass-card rounded-xl p-6 border-status-success/40">
            <h2 className="font-bold text-status-success mb-1">Certificate issued</h2>
            <p className="text-sm text-text-secondary mb-4">Number {view?.certificateNumber}. Anyone can verify it with this number.</p>
            <div className="flex flex-wrap items-center gap-5">
              <QrCode value={`${window.location.origin}/verify?q=${encodeURIComponent(view!.certificateNumber!)}`} size={120} />
              <button onClick={() => router.push(`/verify?q=${encodeURIComponent(view!.certificateNumber!)}`)} className="btn-primary">Verify the certificate</button>
            </div>
            {!view?.cancelledAt && (
              <div className="mt-5 pt-4 border-t border-border-default space-y-2">
                <p className="text-sm text-text-secondary">To amend or cancel, everyone who signed must agree: it is a new notarization linked to this one. {view?.profile?.signing === 'SEQUENTIAL' ? '' : ''}</p>
                <div className="flex flex-wrap gap-3">
                  <a className="btn-secondary text-sm" href={`/citizen/case/new?amends=${view!.id}&kind=AMEND`}>Amend…</a>
                  <a className="btn-secondary text-sm" href={`/citizen/case/new?amends=${view!.id}&kind=CANCEL`}>Cancel…</a>
                  <button className="btn-secondary text-sm" onClick={async () => { try { const c = await issueCaseCopy(view!.id); setCopyNo(c.number); } catch (e) { setError(apiMessage(e, 'No copy could be issued.')); } }}>Get a certified copy</button>
                </div>
                {copyNo && <p className="text-sm text-status-success">Copy issued: <span className="font-mono">{copyNo}</span></p>}
              </div>
            )}
          </div>
        )}
      </div>

      <aside className="w-full lg:w-80">
        <div className="glass-card rounded-xl p-5">
          <h2 className="font-bold mb-4">Progress</h2>
          <ProgressList items={STEPS} done={stepOf(view ?? undefined)} />
        </div>
      </aside>
    </div>
  );
}
