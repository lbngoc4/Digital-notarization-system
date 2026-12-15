'use client';
import { useEffect, useState } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { VerificationResult, VerificationData } from '@/components/VerificationResult';
import { verifyByTokenId, verifyByDocHash, verifyCertification, Certification } from '@/lib/api';

type Outcome = { state: 'valid'; data: VerificationData } | { state: 'revoked'; cancelled?: { at: string; by: string | null; court: string | null } | null } | { state: 'expired' } | { state: 'notfound' } | { state: 'error' };

export default function VerifyPortal() {
  const [searchValue, setSearchValue] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [cert, setCert] = useState<Certification | null>(null);

  const runVerify = async (raw: string) => {
    const value = raw.trim();
    if (!value) return;

    setIsVerifying(true);
    setOutcome(null);
    setCert(null);
    if (/^(SAO|CTCK)-/i.test(value)) {
      // a light certification (certified copy or signature): checked against its batch on-chain
      try {
        setCert(await verifyCertification(value));
      } catch (err: any) {
        setOutcome({ state: err?.response?.status === 404 ? 'notfound' : 'error' });
      } finally {
        setIsVerifying(false);
      }
      return;
    }
    try {
      // "0x…" is a document code; anything else is treated as a certificate number
      const res = value.toLowerCase().startsWith('0x') ? await verifyByDocHash(value) : await verifyByTokenId(value);
      const rec = res.record || {};
      if (res.case?.expired) {
        setOutcome({ state: 'expired' });
        return;
      }
      // Ended in the office (cancelled, court, revoked) even when the chain record still reads active: never show it as valid
      if (res.case?.cancelled || (rec.status && rec.status !== 'ACTIVE' && rec.status !== 'NOTARIZED_MINTED')) {
        setOutcome({ state: 'revoked', cancelled: res.case?.cancelled ?? null });
        return;
      }
      // On-chain records carry a unix timestamp (seconds); the DB fallback carries an ISO date.
      const ts = /^\d+$/.test(String(rec.digitalTimestamp))
        ? Number(rec.digitalTimestamp)
        : Math.floor(new Date(rec.digitalTimestamp).getTime() / 1000);

      setOutcome({
        state: 'valid',
        data: {
          tokenId: res.tokenId,
          certificateNumber: res.certificateNumber,
          docHash: rec.docHash,
          citizenDid: rec.citizenDid,
          notaryDid: rec.notaryDid,
          documentType: rec.documentType,
          timestamp: Number.isFinite(ts) ? ts : undefined,
          blockNumber: rec.blockNumber,
          signature: res.caValidation
            ? { valid: !!res.caValidation.valid, ca: res.caValidation.caProvider, signer: res.caValidation.signer?.subject, errors: res.caValidation.errors || [] }
            : undefined,
          video: res.videoSession ? { seconds: res.videoSession.overlapSeconds } : undefined,
          caseInfo: res.case
            ? {
                profileId: res.case.profileId,
                expiresAt: res.case.expiresAt,
                parties: res.case.parties || [],
                assetChecked: !!res.case.assetChecked,
                pageCount: res.case.pageCount,
                pagesAcknowledged: res.case.pagesAcknowledged,
                sealed: !!res.case.sealed,
                partyCount: res.case.partyCount,
                urgent: !!res.case.urgent,
                cancelled: res.case.cancelled,
                amendments: res.case.amendments,
                amends: res.case.amends,
                corrections: res.case.corrections,
                correctionCount: res.case.correctionCount,
                copiesIssued: res.case.copiesIssued,
                channel: res.case.channel,
                officeSealValid: !!res.caValidation?.orgSeal?.valid,
                timeStamp: res.caValidation?.timestamp?.valid ? res.caValidation.timestamp.genTime : null,
              }
            : undefined,
        },
      });
    } catch (err: any) {
      // 404 means no such certificate; anything else means we could not check
      setOutcome({ state: err?.response?.status === 404 ? 'notfound' : 'error' });
    } finally {
      setIsVerifying(false);
    }
  };

  // Support links like /verify?q=4 (used by the home page search box)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('q');
    if (q) {
      setSearchValue(q);
      runVerify(q);
    }
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runVerify(searchValue);
  };

  return (
    <div className="flex-1 container mx-auto px-4 py-12 max-w-2xl">
      <div className="text-center mb-8">
        <h1 className="text-3xl font-bold mb-3">Verify a notarization certificate</h1>
        <p className="text-text-secondary">
          Check whether a document has been notarized. Anyone can look it up, no sign-in needed.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="glass-card rounded-xl p-5">
        <label htmlFor="verify-input" className="block text-sm font-medium mb-2">
          Certificate number or document code
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="verify-input"
            type="text"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="e.g. CC-2026-000001 or 0x3a4b…"
            className="input flex-1"
          />
          <button type="submit" disabled={isVerifying || !searchValue.trim()} className="btn-primary">
            {isVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            {isVerifying ? 'Checking…' : 'Look up'}
          </button>
        </div>
        <p className="mt-3 text-xs text-text-secondary">
          The certificate number is printed on the certificate the citizen receives after notarization.
        </p>
      </form>

      {outcome && <VerificationResult outcome={outcome} />}
      {cert && (
        <div className="mt-6 glass-card rounded-xl p-6 space-y-2 text-sm border border-status-success/40" role="status">
          <h2 className="text-xl font-bold text-status-success">{cert.kind === 'COPY' ? 'Certified copy' : 'Signature certified'}</h2>
          <p>Number <span className="font-mono">{cert.number}</span>{cert.docName ? ` · ${cert.docName}` : ''}{cert.pageCount ? ` · ${cert.pageCount} pages` : ''}</p>
          {cert.documentKind && <p>Paper: {cert.documentKind.replace(/_/g, ' ').toLowerCase()}. The person signed in front of the notary.</p>}
          <p className="font-mono text-xs break-all">SHA-256 {cert.docHash}</p>
          <p>{cert.intact ? 'The register entry is intact.' : <span className="text-status-error">The register entry does not match its fingerprint.</span>}</p>
          <p>{cert.anchor ? (cert.anchor.proofValid ? `Anchored on the blockchain (batch ${cert.anchor.batchId}): the Merkle proof matches the root held on-chain.` : <span className="text-status-error">Anchored, but the proof does NOT match the on-chain root.</span>) : 'Not anchored on the blockchain yet.'}</p>
        </div>
      )}
    </div>
  );
}
