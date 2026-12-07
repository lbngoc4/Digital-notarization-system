'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRequireNotary } from '@/lib/useRequireNotary';
import { Certification, anchorCertifications, certificationRules, certifyCopy, certifySignature, listCertifications } from '@/lib/api';
import { computeDocumentHash } from '@/lib/zkp';
import { apiMessage } from '@/lib/caseLabels';
import { Loader2 } from 'lucide-react';

const KIND_LABEL: Record<string, string> = {
  APPLICATION: 'Application', DECLARATION: 'Declaration', COMMITMENT: 'Commitment letter', PERSONAL_PAPER: 'Personal paper',
  CONTRACT: 'Contract', TRANSACTION: 'Transaction', WILL: 'Will', POWER_OF_ATTORNEY: 'Power of attorney', PROPERTY_TRANSFER: 'Property transfer',
};

/** Light certifications: a certified copy, or the certification of a signature. No token, just the register and batch anchoring. */
export default function CertifyPage() {
  const { ready } = useRequireNotary();
  const [list, setList] = useState<Certification[]>([]);
  const [rules, setRules] = useState<{ signatureAllowed: string[]; signatureBlocked: string[] } | null>(null);
  const [mode, setMode] = useState<'COPY' | 'SIGNATURE'>('COPY');
  const [file, setFile] = useState<File | null>(null);
  const [docHash, setDocHash] = useState('');
  const [pages, setPages] = useState(1);
  const [sighted, setSighted] = useState(false);
  const [kind, setKind] = useState('APPLICATION');
  const [signerDid, setSignerDid] = useState('');
  const [present, setPresent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const refresh = useCallback(async () => setList(await listCertifications()), []);
  useEffect(() => {
    if (!ready) return;
    refresh().catch(() => setError('The register could not be loaded.'));
    certificationRules().then(setRules).catch(() => undefined);
  }, [ready, refresh]);

  const pick = async (f: File) => {
    setFile(f);
    setDocHash('');
    try { setDocHash(await computeDocumentHash(f)); } catch { setFile(null); setError('This file could not be read.'); }
  };

  const issue = async () => {
    if (!file || !docHash) return;
    setBusy(true); setError(''); setMsg('');
    try {
      const c = mode === 'COPY'
        ? await certifyCopy({ docHash, docName: file.name, pageCount: pages, originalSighted: sighted })
        : await certifySignature({ docHash, docName: file.name, documentKind: kind, signerDid: signerDid.trim(), signedInPresence: present });
      setMsg(`Certified: ${c.number}`);
      setFile(null); setDocHash('');
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'The certification was refused.'));
    } finally { setBusy(false); }
  };

  const anchor = async () => {
    setBusy(true); setError(''); setMsg('');
    try {
      const r = await anchorCertifications();
      setMsg(`Anchored ${r.count} in batch ${r.batchId}.`);
      await refresh();
    } catch (e) {
      setError(apiMessage(e, 'Nothing could be anchored.'));
    } finally { setBusy(false); }
  };

  if (!ready) return null;
  const blocked = mode === 'SIGNATURE' && !!rules?.signatureBlocked.includes(kind);
  const canIssue = !!file && !!docHash && !busy && !blocked && (mode === 'COPY' ? sighted && pages >= 1 : present && signerDid.trim().startsWith('did:'));
  const pending = list.filter((c) => !c.anchored).length;

  return (
    <div className="flex-1 container mx-auto px-4 py-10 max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Certified copies and signatures</h1>
        <Link href="/notary/dashboard" className="underline text-sm">Back to requests</Link>
      </div>

      <div className="glass-card rounded-xl p-6 space-y-4">
        <div className="flex gap-2">
          <button onClick={() => setMode('COPY')} className={mode === 'COPY' ? 'btn-primary' : 'btn-secondary'}>Certified copy</button>
          <button onClick={() => setMode('SIGNATURE')} className={mode === 'SIGNATURE' ? 'btn-primary' : 'btn-secondary'}>Signature</button>
        </div>
        <label className="block">
          <span className="text-sm text-text-secondary">{mode === 'COPY' ? 'The copy' : 'The signed paper'}</span>
          <input type="file" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} className="input w-full mt-1" />
          {file && <span className="block text-xs font-mono text-text-secondary break-all mt-1">{docHash ? `SHA-256 ${docHash}` : 'Computing fingerprint…'}</span>}
        </label>
        {mode === 'COPY' ? (
          <>
            <label className="block text-sm">Pages <input type="number" min={1} max={1000} value={pages} onChange={(e) => setPages(Number(e.target.value))} className="input w-24 ml-2" /></label>
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={sighted} onChange={(e) => setSighted(e.target.checked)} /> I compared this copy with the original, which I have seen.</label>
          </>
        ) : (
          <>
            <label className="block text-sm">What is the paper
              <select value={kind} onChange={(e) => setKind(e.target.value)} className="input w-full mt-1">
                {[...(rules?.signatureAllowed ?? ['APPLICATION']), ...(rules?.signatureBlocked ?? [])].map((k) => <option key={k} value={k}>{KIND_LABEL[k] ?? k}</option>)}
              </select>
            </label>
            {blocked && <p role="alert" className="text-sm text-status-error">A signature on this kind of paper cannot be certified: it is a transaction and has to be notarized as a case.</p>}
            <input value={signerDid} onChange={(e) => setSignerDid(e.target.value)} placeholder="Signer's DID (did:…)" className="input w-full font-mono text-sm" />
            <label className="flex gap-2 text-sm"><input type="checkbox" checked={present} onChange={(e) => setPresent(e.target.checked)} /> The person signed in front of me.</label>
          </>
        )}
        {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
        {msg && <p role="status" className="text-sm text-status-success">{msg}</p>}
        <button disabled={!canIssue} onClick={issue} className="btn-primary">{busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Certify</button>
      </div>

      <div className="glass-card rounded-xl p-6 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold">Register ({list.length})</h2>
          <button disabled={busy || pending === 0} onClick={anchor} className="btn-secondary text-sm">Anchor {pending} pending on the chain</button>
        </div>
        <ul className="text-sm divide-y divide-border-default">
          {list.map((c) => (
            <li key={c.number} className="py-2 flex flex-wrap justify-between gap-2">
              <span><Link href={`/verify?q=${c.number}`} className="underline font-mono">{c.number}</Link> · {c.docName}</span>
              <span className="text-xs text-text-secondary">{c.anchored ? `batch ${c.batchId}` : 'not anchored yet'}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
