'use client';
import Link from 'next/link';
import { docTypeLabel } from '@/lib/labels';
import { Award, Printer, Search } from 'lucide-react';

interface SBTCertificateProps {
  tokenId: string;
  /** Public number, e.g. CC-2026-000001 (older certificates may not have one) */
  certificateNumber?: string | null;
  docHash: string;
  timestamp: string;
  notaryDid: string;
  documentType: string;
}

const caName = (did?: string) => {
  const m = did?.match(/vnpt|viettel|misa/i);
  return m ? m[0].toUpperCase() + '-CA' : undefined;
};

/** Certificate shown to the citizen after notarization. Always rendered as a white "paper" so it prints well. */
export function SBTCertificate({ tokenId, certificateNumber, docHash, timestamp, notaryDid, documentType }: SBTCertificateProps) {
  const date = Number.isFinite(Number(timestamp))
    ? new Date(Number(timestamp) * 1000).toLocaleString('en-US')
    : '—';
  const ca = caName(notaryDid);

  return (
    <div className="flex flex-col items-center w-full">
      <div className="w-full max-w-lg bg-white text-slate-900 rounded-xl border-2 border-emerald-700/60 p-2 shadow-sm print:shadow-none">
        <div className="rounded-lg border border-emerald-700/30 px-6 py-8 text-center">
          <div className="mx-auto w-14 h-14 rounded-full bg-emerald-700 text-white flex items-center justify-center mb-4">
            <Award className="w-7 h-7" />
          </div>
          <p className="text-xs tracking-widest text-slate-500 uppercase mb-1">Certificate</p>
          <h2 className="text-2xl font-bold text-emerald-800 mb-6">ELECTRONIC NOTARIZATION</h2>

          <dl className="text-left space-y-3 text-sm">
            <div className="flex justify-between gap-4 border-b border-slate-200 pb-2">
              <dt className="text-slate-500">Document type</dt>
              <dd className="font-semibold text-right">{docTypeLabel(documentType)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200 pb-2">
              <dt className="text-slate-500">Certificate number</dt>
              <dd className="font-semibold">{certificateNumber || `#${tokenId}`}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200 pb-2">
              <dt className="text-slate-500">Notarized on</dt>
              <dd className="font-semibold text-right">{date}</dd>
            </div>
            <div className="flex justify-between gap-4 border-b border-slate-200 pb-2">
              <dt className="text-slate-500">Notary</dt>
              <dd className="font-semibold text-right">{ca ? `Signed via ${ca}` : 'Confirmed'}</dd>
            </div>
            <div>
              <dt className="text-slate-500 mb-1">Document fingerprint</dt>
              <dd className="font-mono text-xs break-all bg-slate-100 rounded p-2 text-slate-700">{docHash}</dd>
            </div>
          </dl>

          <p className="mt-6 text-xs text-slate-500">
            This certificate cannot be altered and can be looked up publicly using the certificate number above.
          </p>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3 print:hidden">
        <button onClick={() => window.print()} className="btn-secondary">
          <Printer className="w-4 h-4" /> Print or save as PDF
        </button>
        <Link href={`/verify?q=${encodeURIComponent(certificateNumber || tokenId)}`} className="btn-primary">
          <Search className="w-4 h-4" /> Verify this certificate
        </Link>
      </div>
    </div>
  );
}
