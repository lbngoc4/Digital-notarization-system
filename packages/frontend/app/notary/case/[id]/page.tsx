'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useRequireNotary } from '@/lib/useRequireNotary';
import { CaseView, attestCase, downloadCaseDocument, resolveComplaint, downloadSigningPhoto, getCase, getStoredNotary, mintCase, rejectCase, runCaseChecks, sealCaseVideo, signCaseAsNotary } from '@/lib/api';
import { VideoCall } from '@/components/VideoCall';
import { apiMessage, caseStateLabel, roleLabel, shortAddr } from '@/lib/caseLabels';
import { AlertTriangle, CheckCircle2, Clock, Download, Loader2 } from 'lucide-react';

/** The notary's page for one multi-party case: a separate video check per party, then seal and mint. */
export default function NotaryCase() {
  const { id } = useParams() as { id: string };
  const { notary, ready } = useRequireNotary();
  const [view, setView] = useState<CaseView | null>(null);
  const [room, setRoom] = useState<string | null>(null); // the party whose room is open
  const [busy, setBusy] = useState<'' | 'seal' | 'sign' | 'mint'>('');
  const [error, setError] = useState('');
  const [photo, setPhoto] = useState<{ position: number; url: string } | null>(null);
  const [reason, setReason] = useState('');
  const [refusing, setRefusing] = useState(false);
  const [checkBusy, setCheckBusy] = useState(false);
  const [checkNote, setCheckNote] = useState('');
  const [complaintNote, setComplaintNote] = useState<Record<string, string>>({});
  const [noKind, setNoKind] = useState(''); // the statement the notary is about to refuse on
  const [noReason, setNoReason] = useState('');
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const c = await getCase(id);
      if (alive.current) setView(c);
    } catch {
      /* retried */
    }
  }, [id]);
  useEffect(() => {
    alive.current = true;
    refresh();
    const t = setInterval(refresh, 3000);
    return () => { alive.current = false; clearInterval(t); };
  }, [refresh]);

  const run = async (kind: 'seal' | 'sign' | 'mint', action: () => Promise<any>) => {
    setBusy(kind);
    setError('');
    try {
      await action();
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'This action could not be completed. Please try again.'));
    } finally {
      setBusy('');
    }
  };

  const showPhoto = async (position: number) => {
    setError('');
    try {
      const blob = await downloadSigningPhoto(id, position);
      if (photo) URL.revokeObjectURL(photo.url);
      setPhoto({ position, url: URL.createObjectURL(blob) });
    } catch (e) {
      setError(apiMessage(e, 'The photo could not be loaded.'));
    }
  };

  const askRegistry = async () => {
    setCheckBusy(true);
    setError('');
    try {
      const r = await runCaseChecks(id);
      setCheckNote(r.ok ? 'The registry shows nothing in the way.' : r.problem || 'The registry blocks this case.');
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'The registry could not be asked.'));
    } finally {
      setCheckBusy(false);
    }
  };

  const attest = async (kind: string, passed: boolean, note?: string) => {
    setError('');
    try {
      await attestCase(id, kind, passed, note);
      setNoKind('');
      setNoReason('');
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'The statement could not be recorded.'));
    }
  };

  const decide = async (cid: string, outcome: 'DISMISSED' | 'UPHELD') => {
    setError('');
    try {
      await resolveComplaint(id, cid, outcome, (complaintNote[cid] ?? '').trim());
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'The decision could not be recorded.'));
    }
  };

  const refuse = async () => {
    setError('');
    try {
      await rejectCase(id, reason.trim());
      setRefusing(false);
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'The refusal could not be recorded.'));
    }
  };

  const download = async () => {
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

  if (!ready) return null;
  const allJoined = !!view?.parties.every((p) => p.status === 'JOINED');
  const allSigned = !!view && view.signedCount === view.parties.length;
  const needsSigs = view?.profile?.partySignatures;
  const openRoom = view?.parties.find((p) => p.videoRoomId === room);

  return (
    <div className="flex-1 container mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link href="/notary/dashboard" className="text-sm text-text-secondary underline">← Dashboard</Link>
          <h1 className="text-2xl font-bold mt-1">{view?.profile?.name.replace(/_/g, ' ').toLowerCase()} · {view?.docName}</h1>
          <p className="text-sm text-text-secondary">{view ? caseStateLabel(view.state) : 'Loading…'}</p>
        </div>
        {view?.ipfsCid && <button onClick={download} className="btn-secondary text-sm"><Download className="w-4 h-4" /> Download the document</button>}
      </div>

      <div className="glass-card rounded-xl p-5">
        <h2 className="font-bold mb-3">Parties ({view?.parties.filter((p) => p.status === 'JOINED').length ?? 0} of {view?.parties.length ?? 0} joined, {view?.signedCount ?? 0} signed)</h2>
        <ul className="divide-y divide-border-default">
          {view?.parties.map((p) => (
            <li key={p.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
              <div>
                <p className="font-medium">{roleLabel(view, p.role)}</p>
                <p className="font-mono text-xs text-text-secondary">{shortAddr(p.address)} {p.did ? '· ' + p.did.slice(0, 28) + '…' : ''}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className={p.signed ? 'text-status-success flex items-center gap-1' : 'text-text-secondary flex items-center gap-1'}>
                  {p.signed ? <><CheckCircle2 className="w-4 h-4" /> signed</> : p.status === 'JOINED' ? 'joined' : <><Clock className="w-4 h-4" /> not joined</>}
                </span>
                {p.hasPhoto && (
                  <button onClick={() => showPhoto(p.position)} className="btn-secondary text-xs px-3 py-1.5">Signing photo</button>
                )}
                {view.state === 'INITIATED' && p.status === 'JOINED' && (
                  <button onClick={() => setRoom(room === p.videoRoomId ? null : p.videoRoomId)} className="btn-secondary text-xs px-3 py-1.5">
                    {room === p.videoRoomId ? 'Leave this room' : 'Open video room'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {photo && (
        <div className="glass-card rounded-xl p-5 flex flex-wrap items-start gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="Signer at the moment of signing" className="max-h-64 rounded" />
          <div className="text-sm">
            <p className="font-medium">{roleLabel(view, view?.parties.find((p) => p.position === photo.position)?.role || '')} at the moment of signing</p>
            <button onClick={() => { URL.revokeObjectURL(photo.url); setPhoto(null); }} className="underline text-text-secondary mt-2">Close</button>
          </div>
        </div>
      )}

      {openRoom && (
        <div className="glass-card rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-border-default text-sm">Video check: {roleLabel(view, openRoom.role)} (each party has their own session)</div>
          <div className="p-5">
            <VideoCall key={openRoom.videoRoomId} roomId={openRoom.videoRoomId} role="notary" userAddress={notary?.address || ''} userDid={notary?.did || ''} authToken={getStoredNotary()?.token} />
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="flex gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span>{error}</span>
        </div>
      )}

      {view?.assetRef && (
        <div className="glass-card rounded-xl p-5 space-y-3">
          <h2 className="font-bold">Asset: <span className="font-mono">{view.assetRef}</span></h2>
          <ul className="text-sm divide-y divide-border-default">
            {(view.checks ?? []).filter((c) => c.kind.startsWith('ASSET_')).slice(-8).map((c) => (
              <li key={c.id} className="py-1.5 flex flex-wrap justify-between gap-2">
                <span>{c.kind === 'ASSET_OWNER' ? 'Owners' : 'Registry'}: <strong className={c.result === 'CLEAR' ? 'text-status-success' : c.result === 'OWNER_UNVERIFIED' ? '' : 'text-status-error'}>{c.result.replace(/_/g, ' ').toLowerCase()}</strong></span>
                <span className="text-xs text-text-secondary">{new Date(c.checkedAt).toLocaleString()} · {c.by}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-text-secondary">The registry here is simulated. It is asked again automatically before you seal.</p>
          {!view.rejected && view.state !== 'NOTARIZED_MINTED' && (
            <div className="flex items-center gap-3">
              <button onClick={askRegistry} disabled={checkBusy} className="btn-secondary text-sm">{checkBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Ask the registry again</button>
              {checkNote && <span className="text-sm">{checkNote}</span>}
            </div>
          )}
        </div>
      )}

      {view?.notice && (
        <div className="glass-card rounded-xl p-5 space-y-3">
          <h2 className="font-bold">Public notice</h2>
          <p className="text-sm">
            Ends {view.notice.endsAt ? new Date(view.notice.endsAt).toLocaleString() : '—'} · {view.notice.confirmedAt ? `confirmed by the commune (${view.notice.location})` : 'not confirmed by the commune yet'} ·{' '}
            <a href={`/notice/${view.id}`} className="underline">open the public page</a>
          </p>
          {view.notice.blocked && <p className="text-sm text-status-warning">Holding the case: {view.notice.blocked}</p>}
          {view.notice.complaints.map((x) => (
            <div key={x.id} className="border border-border-default rounded-lg p-3 space-y-2 text-sm">
              <p>{x.text}{x.contact ? <span className="text-text-secondary"> · {x.contact}</span> : null}</p>
              {x.resolvedAt ? (
                <p className="text-text-secondary">Decided: {x.outcome?.toLowerCase()}{x.note ? ` · ${x.note}` : ''}</p>
              ) : (
                <>
                  <textarea value={complaintNote[x.id] ?? ''} onChange={(e) => setComplaintNote({ ...complaintNote, [x.id]: e.target.value })} rows={2} maxLength={1000} className="input w-full" placeholder="Your reasons (at least 10 characters)" />
                  <div className="flex gap-2">
                    <button disabled={(complaintNote[x.id] ?? '').trim().length < 10} onClick={() => decide(x.id, 'DISMISSED')} className="btn-secondary text-sm">Dismiss: the notice goes on</button>
                    <button disabled={(complaintNote[x.id] ?? '').trim().length < 10} onClick={() => decide(x.id, 'UPHELD')} className="btn-primary text-sm">Uphold: refuse the case</button>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {!!view?.profile?.requiredAttestations?.length && !view.rejected && (
        <div className="glass-card rounded-xl p-5 space-y-3">
          <h2 className="font-bold">Your statements before sealing</h2>
          <p className="text-sm text-text-secondary">Speak to the person alone if you need to. You cannot seal until you have confirmed each point; if one is not satisfied, the case is refused with your reason.</p>
          {view.profile.requiredAttestations.map((kind) => {
            const done = (view.checks ?? []).some((c) => c.kind === kind && c.result === 'PASS');
            const text = kind === 'CAPACITY' ? 'The person is of sound mind and understands what they are signing' : kind === 'FREE_WILL' ? 'The person acts freely: no pressure, threat or deceit' : kind;
            return (
              <div key={kind} className="border border-border-default rounded-lg p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm">{text}</span>
                  {done ? (
                    <span className="text-sm text-status-success flex items-center gap-1"><CheckCircle2 className="w-4 h-4" /> Confirmed</span>
                  ) : view.state === 'NOTARIZED_MINTED' || view.state === 'SIGNED_CA' ? null : (
                    <span className="flex gap-2">
                      <button onClick={() => attest(kind, true)} className="btn-primary text-sm">Confirm</button>
                      <button onClick={() => setNoKind(noKind === kind ? '' : kind)} className="btn-secondary text-sm">Not satisfied…</button>
                    </span>
                  )}
                </div>
                {noKind === kind && (
                  <>
                    <textarea value={noReason} onChange={(e) => setNoReason(e.target.value)} rows={2} maxLength={1000} className="input w-full" placeholder="What you saw or heard (at least 10 characters)" />
                    <button disabled={noReason.trim().length < 10} onClick={() => attest(kind, false, noReason.trim())} className="btn-primary text-sm">Refuse the case and record this</button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {view?.cancelledAt && (
        <div role="alert" className="flex gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>This certificate was revoked on {new Date(view.cancelledAt).toLocaleString()}{view.courtRef ? ` on the court decision ${view.courtRef}` : ''}. It is no longer valid and takes no further step. Only an administrator can revoke a certificate.</span>
        </div>
      )}

      {view?.rejected && (
        <div role="alert" className="flex gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /><span>You refused this case: {view.rejectReason}</span>
        </div>
      )}

      {view && !view.rejected && view.state !== 'NOTARIZED_MINTED' && view.state !== 'REVOKED' && (
        <div className="glass-card rounded-xl p-5 space-y-3">
          <h2 className="font-bold">Refuse to notarize</h2>
          {!refusing ? (
            <button onClick={() => setRefusing(true)} className="btn-secondary text-sm">Refuse this case…</button>
          ) : (
            <>
              <p className="text-sm text-text-secondary">Give the reason in writing (illegal content, lack of capacity, signs of pressure…). The parties will see it, and the case stops here.</p>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} className="input w-full" placeholder="Reason (at least 10 characters)" />
              <div className="flex gap-3">
                <button disabled={reason.trim().length < 10} onClick={refuse} className="btn-primary">Refuse and record the reason</button>
                <button onClick={() => setRefusing(false)} className="btn-secondary">Cancel</button>
              </div>
            </>
          )}
        </div>
      )}

      <div className="glass-card rounded-xl p-5 space-y-3">
        <h2 className="font-bold">Your steps</h2>
        {view?.rejected && <p className="text-sm text-text-secondary">This case was refused; there are no more steps.</p>}
        {!view?.rejected && view?.state === 'INITIATED' && (
          <>
            <p className="text-sm text-text-secondary">Meet every party in their own room, then seal all the sessions at once. Sealing needs every party to have joined and each session to be long enough.</p>
            <button disabled={!allJoined || busy !== ''} onClick={() => run('seal', () => sealCaseVideo(id))} className="btn-primary">
              {busy === 'seal' ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Seal the verification of all parties
            </button>
          </>
        )}
        {!view?.rejected && view?.state === 'VIDEO_VERIFIED' && (
          <>
            <p className="text-sm text-text-secondary">
              {needsSigs ? 'The parties are signing the document. You can seal once every party has signed.' : 'You can seal the case.'}{!view.ipfsCid ? ' The document has not been uploaded yet.' : ''}
            </p>
            <button disabled={(needsSigs && !allSigned) || !view.ipfsCid || busy !== ''} onClick={() => run('sign', () => signCaseAsNotary(id))} className="btn-primary">
              {busy === 'sign' ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Sign as notary (with the office seal and a time-stamp)
            </button>
          </>
        )}
        {!view?.rejected && view?.state === 'SIGNED_CA' && (
          <button disabled={busy !== ''} onClick={() => run('mint', () => mintCase(id))} className="btn-primary">
            {busy === 'mint' ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Issue the certificate
          </button>
        )}
        {view?.state === 'NOTARIZED_MINTED' && (
          <p className="text-sm">
            Certificate <strong>{view.certificateNumber}</strong> issued. <Link href={`/verify?q=${encodeURIComponent(view.certificateNumber || '')}`} className="underline">Verify it</Link>
          </p>
        )}
      </div>
    </div>
  );
}
