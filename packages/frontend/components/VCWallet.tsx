'use client';
import { useVC } from '@/contexts/VCContext';
import { BadgeCheck, ChevronDown, Copy } from 'lucide-react';
import { useState } from 'react';

export function VCWallet() {
  const { credential, holderDid, citizenInfo } = useVC();
  const [copied, setCopied] = useState(false);

  if (!credential) return null;
  const subject = credential.credentialSubject;

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });

  const copyId = () => {
    if (!holderDid) return;
    navigator.clipboard?.writeText(holderDid);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const rows: [string, string][] = [
    ...(citizenInfo ? ([['Birth year', String(citizenInfo.birthYear)]] as [string, string][]) : []),
    ['Nationality', subject.nationality],
    ['Residence', subject.residenceProvince],
    ['Issued by', credential.issuer.name],
    ['Issued on', formatDate(credential.issuanceDate)],
    ['Valid until', formatDate(credential.expirationDate)],
  ];

  return (
    <div className="glass-card rounded-xl overflow-hidden w-full">
      <div className="p-6 flex justify-between items-start gap-3 border-b border-border-default">
        <div>
          <p className="text-xs font-medium text-text-secondary uppercase tracking-wide mb-1">Identity information</p>
          <h2 className="text-xl font-bold">{subject.fullName}</h2>
        </div>
        <span className="status-badge active shrink-0">
          <BadgeCheck className="w-3.5 h-3.5" /> Verified
        </span>
      </div>

      <dl className="divide-y divide-border-default">
        {rows.map(([label, value]) => (
          <div key={label} className="px-6 py-3 flex justify-between gap-4 text-sm">
            <dt className="text-text-secondary">{label}</dt>
            <dd className="font-medium text-right">{value}</dd>
          </div>
        ))}
        <div className="px-6 py-3 flex justify-between gap-4 text-sm">
          <dt className="text-text-secondary">Age</dt>
          <dd className="font-medium text-right">{citizenInfo && new Date().getFullYear() - citizenInfo.birthYear >= 18 ? 'Over 18' : 'Under 18'}</dd>
        </div>
      </dl>

      <details className="group border-t border-border-default">
        <summary className="px-6 py-3 cursor-pointer text-sm text-text-secondary hover:text-text-primary flex items-center justify-between list-none">
          Technical details
          <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
        </summary>
        <div className="px-6 pb-5">
          <div className="bg-primary-bg rounded-lg p-3 border border-border-default flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs text-text-secondary mb-0.5">Digital identifier (DID)</p>
              <p className="font-mono text-xs break-all">{holderDid}</p>
            </div>
            <button onClick={copyId} title="Copy" className="p-1 rounded hover:bg-border-default shrink-0 text-xs flex items-center gap-1">
              <Copy className="w-3.5 h-3.5" />
              {copied && <span>Copied</span>}
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
