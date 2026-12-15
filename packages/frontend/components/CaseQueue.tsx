'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CaseView, listCases } from '@/lib/api';
import { caseStateLabel } from '@/lib/caseLabels';

/** Multi-party cases waiting for the notary (each has its own page; the single-citizen queue is below). */
export function CaseQueue() {
  const [cases, setCases] = useState<CaseView[] | null>(null);
  useEffect(() => {
    const load = () => listCases().then(setCases).catch(() => setCases(null));
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);
  if (!cases || cases.length === 0) return null;
  return (
    <section className="glass-card rounded-xl p-5 mb-6" aria-label="Cases with several parties">
      <h2 className="font-bold mb-3">Cases with several parties</h2>
      <ul className="divide-y divide-border-default">
        {cases.map((c) => (
          <li key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div>
              <p className="font-medium">{c.profile?.name.replace(/_/g, ' ').toLowerCase() ?? c.profileId} · {c.docName}</p>
              <p className="text-xs text-text-secondary">
                {c.parties.filter((p) => p.status === 'JOINED').length}/{c.parties.length} joined · {c.signedCount} signed · {c.cancelledAt ? 'Revoked' : caseStateLabel(c.state)}
              </p>
            </div>
            <Link href={`/notary/case/${c.id}`} className="btn-primary text-xs px-3 py-1.5">{c.state === 'NOTARIZED_MINTED' ? 'View' : 'Open'}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
