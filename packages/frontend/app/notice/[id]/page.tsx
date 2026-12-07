'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { PublicNotice, confirmNoticeAsCommune, fileComplaint, getPublicNotice } from '@/lib/api';
import { apiMessage } from '@/lib/caseLabels';
import { AlertTriangle, CheckCircle2, Clock, Loader2 } from 'lucide-react';

/**
 * The public notice of a case that needs one (a division of an estate): what it is about, until when, whether the
 * commune confirmed it, and a place for anyone to object. The commune box simulates the commune's confirmation.
 */
export default function NoticePage() {
  const { id } = useParams() as { id: string };
  const [notice, setNotice] = useState<PublicNotice | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState('');
  const [where, setWhere] = useState('');

  const load = useCallback(async () => {
    try {
      setNotice(await getPublicNotice(id));
      setError('');
    } catch (e) {
      setError(apiMessage(e, 'This notice could not be found.'));
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      await fileComplaint(id, text.trim(), contact.trim() || undefined);
      setSent(true);
      setText('');
      await load();
    } catch (e) {
      setError(apiMessage(e, 'The complaint could not be sent.'));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await confirmNoticeAsCommune(id, key.trim(), where.trim());
      await load();
    } catch (e) {
      setError(apiMessage(e, 'The confirmation was refused.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex-1 container mx-auto px-4 py-10 max-w-2xl space-y-6">
      <h1 className="text-3xl font-bold text-center">Public notice</h1>
      {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
      {notice && (
        <>
          <div className="glass-card rounded-xl p-6 space-y-2 text-sm">
            <p>A notarization of type <strong>{notice.profileName.replace(/_/g, ' ').toLowerCase()}</strong> is being prepared.</p>
            {notice.subject.label && <p>{notice.subject.label}: <strong className="font-mono">{notice.subject.ref}</strong></p>}
            <p>{notice.partyCount} people take part. Anyone who has a right in this matter and was not told may object below.</p>
            <p className="flex items-center gap-2"><Clock className="w-4 h-4" /> Posted {new Date(notice.postedAt).toLocaleDateString('en-US')}; the notice runs until <strong>{notice.endsAt ? new Date(notice.endsAt).toLocaleDateString('en-US') : '—'}</strong>{notice.periodOver ? ' (over)' : ''}.</p>
            <p className="flex items-center gap-2">
              {notice.confirmedAt ? <><CheckCircle2 className="w-4 h-4 text-status-success" /> Confirmed by the commune{notice.location ? ` (${notice.location})` : ''}.</> : <>Not confirmed by the commune yet.</>}
            </p>
            {notice.refused && <p className="text-status-error flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> The notary refused this case.</p>}
            {notice.onHold && <p className="text-status-warning flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> On hold: {notice.openComplaints} complaint(s) are waiting for the notary.</p>}
          </div>

          {!notice.refused && notice.state !== 'NOTARIZED_MINTED' && (
            <div className="glass-card rounded-xl p-6 space-y-3">
              <h2 className="font-bold">Object to this division</h2>
              {sent ? <p className="text-sm text-status-success">Your complaint was recorded. The notary must decide it before the case can go on.</p> : (
                <>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={2000} className="input w-full" placeholder="What is wrong (at least 10 characters)" />
                  <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={200} className="input w-full" placeholder="How the notary can reach you (optional)" />
                  <button disabled={busy || text.trim().length < 10} onClick={send} className="btn-primary">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Send the complaint</button>
                </>
              )}
            </div>
          )}

          {!notice.confirmedAt && !notice.refused && (
            <div className="glass-card rounded-xl p-6 space-y-3 border border-dashed border-border-default">
              <h2 className="font-bold">Commune (simulated)</h2>
              <p className="text-sm text-text-secondary">In real life the commune confirms that it posted the notice. Here a shared demo key stands in for it (<span className="font-mono">commune-demo</span> in development).</p>
              <input value={where} onChange={(e) => setWhere(e.target.value)} className="input w-full" placeholder="Where it was posted, e.g. Commune board, ward 3" />
              <input value={key} onChange={(e) => setKey(e.target.value)} type="password" className="input w-full" placeholder="Commune key" />
              <button disabled={busy || where.trim().length < 3 || !key} onClick={confirm} className="btn-secondary">Confirm the notice was posted</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
