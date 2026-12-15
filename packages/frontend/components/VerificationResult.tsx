'use client';
import { docTypeLabel } from '@/lib/labels';
import { QrCode } from './QrCode';
import { CheckCircle2, XCircle, AlertTriangle, ChevronDown, Copy } from 'lucide-react';

export interface VerificationData {
  tokenId?: string;
  certificateNumber?: string | null;
  docHash?: string;
  citizenDid?: string;
  notaryDid?: string;
  documentType?: string;
  timestamp?: number;
  blockNumber?: string;
  /** Independent re-check by the server of the notary's CA signature */
  signature?: { valid: boolean; ca?: string; signer?: string; errors: string[] };
  /** Sealed video session evidence */
  video?: { seconds: number };
  /** Multi-party case: the rules it ran under, its end of validity, and each role with whether it signed (no names) */
  caseInfo?: { profileId: string; expiresAt?: string | null; parties: { role: string; signed: boolean }[]; officeSealValid?: boolean; timeStamp?: string | null; assetChecked?: boolean; pageCount?: number; pagesAcknowledged?: number; sealed?: boolean; partyCount?: number; urgent?: boolean; channel?: string; cancelled?: { at: string; by: string | null; court: string | null } | null; amendments?: { kind: string; certificateNumber: string }[]; amends?: { certificateNumber: string; kind: string } | null; corrections?: { text: string; at: string }[]; correctionCount?: number; copiesIssued?: number };
}

type Outcome = { state: 'valid'; data: VerificationData } | { state: 'revoked'; cancelled?: { at: string; by: string | null; court: string | null } | null } | { state: 'expired' } | { state: 'notfound' } | { state: 'error' };

const caName = (did?: string) => {
  const m = did?.match(/vnpt|viettel|misa/i);
  return m ? m[0].toUpperCase() + '-CA' : undefined;
};
const shortId = (v?: string) => (v && v.length > 26 ? v.slice(0, 16) + '…' + v.slice(-6) : v);

export function VerificationResult({ outcome }: { outcome: Outcome }) {
  if (outcome.state !== 'valid') {
    const info = {
      notfound: {
        icon: <XCircle className="w-10 h-10 text-status-error shrink-0" />,
        tone: 'border-status-error/40',
        title: 'Certificate not found',
        text: 'No notarization certificate matches what you entered. Please check the certificate number or document code.',
      },
      revoked: {
        icon: <AlertTriangle className="w-10 h-10 text-status-warning shrink-0" />,
        tone: 'border-status-warning/40',
        title: 'Certificate revoked',
        text: 'This certificate was issued before but is no longer valid.',
      },
      expired: {
        icon: <AlertTriangle className="w-10 h-10 text-status-warning shrink-0" />,
        tone: 'border-status-warning/40',
        title: 'Certificate expired',
        text: 'This certificate was issued and has not been revoked, but its period of validity has ended.',
      },
      error: {
        icon: <AlertTriangle className="w-10 h-10 text-status-warning shrink-0" />,
        tone: 'border-status-warning/40',
        title: 'Cannot check right now',
        text: 'Cannot reach the server. Please try again in a few minutes.',
      },
    }[outcome.state];

    return (
      <div className={`mt-6 glass-card rounded-xl p-6 flex items-start gap-4 border ${info.tone}`} role="status">
        {info.icon}
        <div>
          <h2 className="text-xl font-bold mb-1">{info.title}</h2>
          <p className="text-text-secondary">{info.text}</p>
          {outcome.state === 'revoked' && outcome.cancelled && (
            <p className="text-sm text-text-secondary mt-2">
              Revoked on {new Date(outcome.cancelled.at).toLocaleDateString()}
              {outcome.cancelled.court ? ` on the court decision: ${outcome.cancelled.court}` : outcome.cancelled.by ? `, cancelled by certificate ${outcome.cancelled.by}` : ''}.
            </p>
          )}
        </div>
      </div>
    );
  }

  const d = outcome.data;
  const ca = caName(d.notaryDid);
  const rows: [string, string][] = [
    ['Document type', d.documentType === 'SEALED' ? 'Confidential (not shown)' : docTypeLabel(d.documentType)],
    ['Certificate number', d.certificateNumber || (d.tokenId ? `#${d.tokenId}` : '—')],
    ['Notarized on', d.timestamp ? new Date(d.timestamp * 1000).toLocaleString('en-US') : '—'],
    ['Notary', ca ? `Signed via ${ca}` : d.notaryDid ? 'Confirmed' : '—'],
    ...(d.citizenDid ? ([['Requested by', shortId(d.citizenDid)]] as [string, string | undefined][]).map(([a, b]) => [a, b ?? '—'] as [string, string]) : []),
    ...(d.caseInfo
      ? ([
          d.caseInfo.sealed
            ? ['Parties', `${d.caseInfo.partyCount ?? '?'} (not listed: this record is confidential)`]
            : ['Parties', d.caseInfo.parties.map((p) => `${p.role.replace(/_/g, ' ').toLowerCase()}: ${p.signed ? 'signed' : 'not signed'}`).join(' · ')],
          ...(d.caseInfo.urgent ? ([['Procedure', 'Urgent: valid for a limited time only']] as [string, string][]) : []),
          ...(d.caseInfo.assetChecked ? ([['Asset', 'Checked against the (simulated) land registry; locked while the case was open']] as [string, string][]) : []),
          ...(d.caseInfo.pageCount ? ([['Pages', `${d.caseInfo.pageCount} pages; acknowledged by ${d.caseInfo.pagesAcknowledged} of ${d.caseInfo.parties.length} parties`]] as [string, string][]) : []),
          ...(d.caseInfo.cancelled ? ([['Status', d.caseInfo.cancelled.court ? `Revoked on a court decision: ${d.caseInfo.cancelled.court}` : `Cancelled by certificate ${d.caseInfo.cancelled.by ?? ''}`]] as [string, string][]) : []),
          ...(d.caseInfo.amends ? ([['Amends', `${d.caseInfo.amends.kind === 'CANCEL' ? 'Cancels' : 'Amends'} certificate ${d.caseInfo.amends.certificateNumber}`]] as [string, string][]) : []),
          ...(d.caseInfo.amendments?.length ? ([['Amendments', d.caseInfo.amendments.map((a) => `${a.kind.toLowerCase()}: ${a.certificateNumber}`).join(' · ')]] as [string, string][]) : []),
          ...(d.caseInfo.corrections?.length ? d.caseInfo.corrections.map((c, i) => [`Correction ${i + 1}`, c.text] as [string, string]) : d.caseInfo.correctionCount ? ([['Corrections', `${d.caseInfo.correctionCount} technical correction(s) attached`]] as [string, string][]) : []),
          ...(d.caseInfo.copiesIssued ? ([['Copies issued', String(d.caseInfo.copiesIssued)]] as [string, string][]) : []),
          ['Office seal', d.caseInfo.officeSealValid ? 'Notary office seal verified' : 'Not verified'],
          ['Time-stamp', d.caseInfo.timeStamp ? `${new Date(d.caseInfo.timeStamp).toLocaleString('en-US')} (simulated time-stamp authority)` : 'None'],
          ['Valid until', d.caseInfo.expiresAt ? new Date(d.caseInfo.expiresAt).toLocaleDateString('en-US') : 'No end date'],
        ] as [string, string][])
      : []),
    ...(d.video ? ([['Video session', `${d.video.seconds}s recorded with both parties present`]] as [string, string][]) : []),
  ];
  const tech: [string, string | undefined][] = [
    ['Document fingerprint (SHA-256)', d.docHash],
    ...(d.citizenDid ? ([['Citizen identifier (DID)', d.citizenDid]] as [string, string | undefined][]) : []),
    ['Notary identifier (DID)', d.notaryDid],
    ['Blockchain block number', d.blockNumber],
  ];

  return (
    <div className="mt-6 glass-card rounded-xl overflow-hidden border border-status-success/40" role="status">
      <div className="p-6 flex items-start gap-4 bg-status-success/10">
        <CheckCircle2 className="w-10 h-10 text-status-success shrink-0" />
        <div>
          <h2 className="text-xl font-bold text-status-success mb-1">Document notarized</h2>
          <p className="text-text-secondary">The certificate is valid and has not been revoked.</p>
        </div>
      </div>

      {d.signature && (
        <div
          role={d.signature.valid ? 'status' : 'alert'}
          className={'px-6 py-3 text-sm border-t border-border-default ' + (d.signature.valid ? 'text-status-success' : 'text-status-error')}
        >
          {d.signature.valid
            ? `Digital signature verified against the ${d.signature.ca ?? 'CA'} certificate chain` + (d.signature.signer ? ` (${d.signature.signer.split(',')[0].replace('CN=', '')})` : '')
            : `Digital signature could NOT be verified: ${d.signature.errors.join('; ')}`}
        </div>
      )}

      <dl className="divide-y divide-border-default">
        {rows.map(([label, value]) => (
          <div key={label} className="px-6 py-3 flex flex-col sm:flex-row sm:justify-between gap-1">
            <dt className="text-sm text-text-secondary">{label}</dt>
            <dd className="text-sm font-medium sm:text-right">{value}</dd>
          </div>
        ))}
      </dl>

      {d.certificateNumber && typeof window !== 'undefined' && (
        <div className="px-6 py-4 border-t border-border-default flex items-center gap-4">
          <QrCode value={`${window.location.origin}/verify?q=${encodeURIComponent(d.certificateNumber)}`} size={110} />
          <p className="text-xs text-text-secondary">Scan to open this verification page. Anyone holding a printed copy can check it this way.</p>
        </div>
      )}

      <details className="group border-t border-border-default">
        <summary className="px-6 py-3 cursor-pointer text-sm text-text-secondary hover:text-text-primary flex items-center justify-between list-none">
          Technical details (for verification)
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-6 pb-5 space-y-2">
          {tech.map(([label, value]) =>
            value ? (
              <div key={label} className="bg-primary-bg rounded-lg p-3 border border-border-default flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-text-secondary mb-0.5">{label}</p>
                  <p className="font-mono text-xs break-all">{value}</p>
                </div>
                <button
                  onClick={() => navigator.clipboard?.writeText(value)}
                  title="Copy"
                  className="p-1 rounded hover:bg-border-default shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : null,
          )}
        </div>
      </details>
    </div>
  );
}
