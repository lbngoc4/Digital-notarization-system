'use client';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react';
import {
  AdminCertificate, AdminNotary, AdminOverview, AdminProfile, adminApi, adminError, useRequireAdmin,
} from '@/lib/admin';

type Tab = 'overview' | 'notaries' | 'profiles' | 'certificates';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'notaries', label: 'Notaries' },
  { key: 'profiles', label: 'Transaction types' },
  { key: 'certificates', label: 'Certificates' },
];

type Note = { kind: 'ok' | 'error'; text: string } | null;

function Banner({ note }: { note: Note }) {
  if (!note) return null;
  const ok = note.kind === 'ok';
  return (
    <div role={ok ? 'status' : 'alert'} className={'flex items-start gap-2 p-3 rounded-lg border text-sm ' + (ok ? 'border-status-success/40 bg-status-success/10 text-status-success' : 'border-status-error/40 bg-status-error/10 text-status-error')}>
      {ok ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />}
      <span>{note.text}</span>
    </div>
  );
}

const short = (a: string) => `${a.slice(0, 8)}…${a.slice(-6)}`;

export default function AdminDashboard() {
  const { admin, ready } = useRequireAdmin();
  const [tab, setTab] = useState<Tab>('overview');
  const [note, setNote] = useState<Note>(null);
  if (!ready) return <div className="flex-1 flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin" /></div>;
  return (
    <div className="container mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">System administration</h1>
        <p className="text-sm text-text-secondary">Signed in as {admin?.name}. Changes are sent to the contract by the service key.</p>
      </div>
      <div className="flex gap-2 flex-wrap border-b border-border-default">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => { setTab(t.key); setNote(null); }}
            className={'px-4 py-2 text-sm font-medium -mb-px border-b-2 ' + (tab === t.key ? 'border-accent-primary text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary')}>
            {t.label}
          </button>
        ))}
      </div>
      <Banner note={note} />
      {tab === 'overview' && <OverviewTab setNote={setNote} />}
      {tab === 'notaries' && <NotariesTab setNote={setNote} />}
      {tab === 'profiles' && <ProfilesTab setNote={setNote} />}
      {tab === 'certificates' && <CertificatesTab setNote={setNote} />}
    </div>
  );
}

type TabProps = { setNote: (n: Note) => void };

function useLoad<T>(fn: () => Promise<T>, setNote: (n: Note) => void) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    setLoading(true);
    try { setData(await fn()); } catch (e) { setNote({ kind: 'error', text: adminError(e) }); } finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { reload(); }, [reload]);
  return { data, loading, reload };
}

function OverviewTab({ setNote }: TabProps) {
  const { data, loading, reload } = useLoad<AdminOverview>(adminApi.overview, setNote);
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (!data) return;
    const pause = !data.chain.paused;
    if (pause && !confirm('Pause the system? No new case can be opened, joined or signed until it is resumed. Revocation stays possible.')) return;
    setBusy(true);
    try { await adminApi.setPaused(pause); setNote({ kind: 'ok', text: pause ? 'The system is paused.' : 'The system is running again.' }); await reload(); }
    catch (e) { setNote({ kind: 'error', text: adminError(e) }); } finally { setBusy(false); }
  };
  if (loading && !data) return <Loader2 className="w-5 h-5 animate-spin" />;
  if (!data) return null;
  const { chain, certificates: c } = data;
  const stat = (label: string, n: number, warn = false) => (
    <div className={'glass-card rounded-xl p-4 ' + (warn && n > 0 ? 'border border-status-warning/50' : '')}>
      <p className="text-2xl font-bold">{n}</p><p className="text-xs text-text-secondary">{label}</p>
    </div>
  );
  return (
    <div className="space-y-6">
      {!chain.connected && <Banner note={{ kind: 'error', text: 'The blockchain is not reachable: nothing can be changed.' }} />}
      {chain.connected && !chain.serviceKeyIsAdmin && <Banner note={{ kind: 'error', text: 'The service key does not hold the administrator role on the contract: changes and revocations will fail.' }} />}
      <div className="glass-card rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold flex items-center gap-2">
            {chain.paused ? <PauseCircle className="w-5 h-5 text-status-warning" /> : <PlayCircle className="w-5 h-5 text-status-success" />}
            {chain.paused ? 'Paused' : 'Running'}
          </h2>
          <p className="text-sm text-text-secondary">Service key {chain.serviceKey ? short(chain.serviceKey) : 'n/a'} · {chain.serviceKeyIsAdmin ? 'holds the administrator role' : 'no administrator role'}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={reload} className="btn-secondary text-sm"><RefreshCw className="w-4 h-4" /> Refresh</button>
          <button disabled={busy || !chain.connected || !chain.serviceKeyIsAdmin} onClick={toggle} className="btn-primary text-sm">
            {chain.paused ? 'Resume the system' : 'Pause the system'}
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        {stat('In force', c.inForce)}
        {stat('Open cases', c.open)}
        {stat('Revoked', c.revoked)}
        {stat('Refused', c.refused)}
        {stat('Revoked here, not on chain', c.needChainRetry, true)}
      </div>
    </div>
  );
}

function NotariesTab({ setNote }: TabProps) {
  const { data, loading, reload } = useLoad<AdminNotary[]>(adminApi.notaries, setNote);
  const [wallet, setWallet] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, okText: string) => {
    setBusy(true); setNote(null);
    try { await fn(); setNote({ kind: 'ok', text: okText }); await reload(); }
    catch (e) { setNote({ kind: 'error', text: adminError(e) }); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <div className="glass-card rounded-xl p-5 space-y-3">
        <h2 className="font-bold">Give a wallet the notary role</h2>
        <p className="text-sm text-text-secondary">The role lets the wallet record sessions and sign for the office on the contract. The person also needs a sign-in account (the accounts file).</p>
        <div className="flex gap-2 flex-wrap">
          <input className="input flex-1 min-w-[18rem] font-mono text-sm" placeholder="0x…" value={wallet} onChange={(e) => setWallet(e.target.value.trim())} />
          <button disabled={busy || !/^0x[0-9a-fA-F]{40}$/.test(wallet)} className="btn-primary" onClick={() => run(async () => { await adminApi.addNotary(wallet); setWallet(''); }, 'The notary role was granted.')}>Grant</button>
        </div>
      </div>
      <div className="glass-card rounded-xl p-5 overflow-x-auto">
        {loading && !data ? <Loader2 className="w-5 h-5 animate-spin" /> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-text-secondary"><th className="py-2">Notary</th><th>Wallet</th><th>Sign-in</th><th>Role on chain</th><th /></tr></thead>
            <tbody>
              {data?.map((n) => (
                <tr key={n.wallet} className="border-t border-border-default">
                  <td className="py-2">{n.name ?? <span className="text-text-secondary">no account</span>}{n.username && <span className="block text-xs text-text-secondary font-mono">{n.username}</span>}</td>
                  <td className="font-mono text-xs">{short(n.wallet)}</td>
                  <td>{n.canSignIn ? 'Yes' : 'No'}</td>
                  <td><span className={'status-badge ' + (n.onChainRole ? 'active' : 'revoked')}>{n.onChainRole ? 'Notary' : 'None'}</span></td>
                  <td className="text-right">
                    {n.onChainRole
                      ? <button disabled={busy} className="btn-secondary text-xs" onClick={() => confirm(`Take the notary role from ${n.name ?? n.wallet}?`) && run(() => adminApi.removeNotary(n.wallet), 'The notary role was removed.')}>Remove role</button>
                      : <button disabled={busy} className="btn-secondary text-xs" onClick={() => run(() => adminApi.addNotary(n.wallet), 'The notary role was granted.')}>Grant role</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ProfilesTab({ setNote }: TabProps) {
  const { data, loading, reload } = useLoad<AdminProfile[]>(adminApi.profiles, setNote);
  const [busy, setBusy] = useState('');
  const set = async (p: AdminProfile, active: boolean) => {
    if (!active && !confirm(`Stop opening new "${p.name}" cases? Cases already open are not affected.`)) return;
    setBusy(p.id); setNote(null);
    try { await adminApi.setProfileActive(p.id, active); setNote({ kind: 'ok', text: `${p.name} is now ${active ? 'on' : 'off'}.` }); await reload(); }
    catch (e) { setNote({ kind: 'error', text: adminError(e) }); } finally { setBusy(''); }
  };
  return (
    <div className="glass-card rounded-xl p-5 overflow-x-auto">
      {loading && !data ? <Loader2 className="w-5 h-5 animate-spin" /> : (
        <table className="w-full text-sm">
          <thead><tr className="text-left text-text-secondary"><th className="py-2">Transaction type</th><th>Version</th><th>On chain</th><th /></tr></thead>
          <tbody>
            {data?.map((p) => (
              <tr key={p.id} className="border-t border-border-default">
                <td className="py-2">{p.name}<span className="block text-xs text-text-secondary font-mono">{p.id}</span></td>
                <td>v{p.version}</td>
                <td>{!p.registered ? <span className="status-badge pending">Not registered</span> : <span className={'status-badge ' + (p.active ? 'active' : 'revoked')}>{p.active ? 'Open for new cases' : 'Switched off'}</span>}</td>
                <td className="text-right">
                  {p.registered && (p.active
                    ? <button disabled={busy === p.id} className="btn-secondary text-xs" onClick={() => set(p, false)}>Switch off</button>
                    : <button disabled={busy === p.id} className="btn-primary text-xs" onClick={() => set(p, true)}>Switch on</button>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

type Dialog = { cert: AdminCertificate; mode: 'reason' | 'court' } | null;

function CertificatesTab({ setNote }: TabProps) {
  const { data, loading, reload } = useLoad<AdminCertificate[]>(adminApi.certificates, setNote);
  const [filter, setFilter] = useState<'all' | 'force' | 'revoked' | 'retry'>('all');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [court, setCourt] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const inForce = (c: AdminCertificate) => c.state === 'NOTARIZED_MINTED' && !c.cancelledAt;
  const rows = (data ?? []).filter((c) =>
    filter === 'force' ? inForce(c) : filter === 'revoked' ? !!c.cancelledAt : filter === 'retry' ? c.chainOutOfStep : true);

  const close = () => { setDialog(null); setCourt(''); setReason(''); };
  const report = (r: { revokedOnChain: boolean; onChainError?: string; certificateNumber: string | null }) =>
    setNote(r.revokedOnChain
      ? { kind: 'ok', text: `${r.certificateNumber ?? 'The certificate'} is revoked, on the chain too.` }
      : { kind: 'error', text: `${r.certificateNumber ?? 'The certificate'} is marked revoked here, but the chain was NOT told: ${r.onChainError}. It still reads as valid on the chain until you retry.` });

  const submit = async () => {
    if (!dialog) return;
    setBusy(true); setNote(null);
    try {
      report(dialog.mode === 'court'
        ? await adminApi.courtRevoke(dialog.cert.id, court.trim(), reason.trim())
        : await adminApi.revoke(dialog.cert.id, reason.trim()));
      close(); await reload();
    } catch (e) { setNote({ kind: 'error', text: adminError(e) }); } finally { setBusy(false); }
  };
  const retry = async (c: AdminCertificate) => {
    setBusy(true); setNote(null);
    try { await adminApi.retryChain(c.id); setNote({ kind: 'ok', text: `The chain now holds ${c.certificateNumber ?? 'the certificate'} as revoked.` }); await reload(); }
    catch (e) { setNote({ kind: 'error', text: adminError(e) }); } finally { setBusy(false); }
  };

  const valid = dialog?.mode === 'court' ? court.trim().length >= 5 && reason.trim().length >= 10 : reason.trim().length >= 10;
  return (
    <div className="space-y-4">
      <div className="flex gap-2 flex-wrap items-center">
        {([['all', 'All'], ['force', 'In force'], ['revoked', 'Revoked'], ['retry', 'Needs chain retry']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} className={'text-sm px-3 py-1.5 rounded-lg border ' + (filter === k ? 'border-accent-primary bg-accent-primary/5' : 'border-border-default')}>{l}</button>
        ))}
        <button onClick={reload} className="btn-secondary text-sm ml-auto"><RefreshCw className="w-4 h-4" /> Refresh</button>
      </div>
      <div className="glass-card rounded-xl p-5 overflow-x-auto">
        {loading && !data ? <Loader2 className="w-5 h-5 animate-spin" /> : rows.length === 0 ? <p className="text-sm text-text-secondary">Nothing here.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-text-secondary"><th className="py-2">Certificate</th><th>Type</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-t border-border-default">
                  <td className="py-2 font-mono text-xs">{c.certificateNumber ?? <span className="text-text-secondary">not issued ({c.id.slice(0, 8)})</span>}</td>
                  <td>{c.profileId}{c.kind === 'request' && <span className="block text-xs text-text-secondary">Single request</span>}</td>
                  <td>
                    {c.cancelledAt
                      ? <span className="status-badge revoked">Revoked{c.courtRef ? ' (court)' : ''}</span>
                      : inForce(c) ? <span className="status-badge active">In force</span>
                      : <span className="status-badge pending">{c.rejected ? 'Refused' : 'Open'}</span>}
                    {c.chainOutOfStep && <span className="block text-xs text-status-warning mt-1">Chain still holds it as valid</span>}
                  </td>
                  <td className="text-right space-x-2 whitespace-nowrap">
                    {inForce(c) && (<>
                      <button disabled={busy} className="btn-secondary text-xs" onClick={() => setDialog({ cert: c, mode: 'reason' })}>Revoke…</button>
                      <button disabled={busy} className="btn-secondary text-xs" onClick={() => setDialog({ cert: c, mode: 'court' })}>Court decision…</button>
                    </>)}
                    {/* A single-party request that is still open can be cancelled by the administrator too */}
                    {c.kind === 'request' && !inForce(c) && !c.cancelledAt && (
                      <button disabled={busy} className="btn-secondary text-xs" onClick={() => setDialog({ cert: c, mode: 'reason' })}>Cancel…</button>
                    )}
                    {c.chainOutOfStep && <button disabled={busy} className="btn-primary text-xs" onClick={() => retry(c)}>Tell the chain again</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {dialog && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="glass-card rounded-xl p-6 w-full max-w-lg space-y-3 bg-primary-card">
            <h2 className="font-bold text-lg">{dialog.mode === 'court' ? 'Revoke on a court decision' : 'Revoke the certificate'} {dialog.cert.certificateNumber ?? ''}</h2>
            <p className="text-sm text-text-secondary">The request or certificate stops being valid for everyone who checks it. This cannot be undone.</p>
            {dialog.mode === 'court' && (
              <input className="input w-full" maxLength={300} placeholder="Court decision (number, court, date)" value={court} onChange={(e) => setCourt(e.target.value)} />
            )}
            <textarea className="input w-full" rows={3} maxLength={1000} placeholder="Reason (at least 10 characters)" value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex gap-3 justify-end">
              <button className="btn-secondary" onClick={close}>Cancel</button>
              <button className="btn-primary" disabled={!valid || busy} onClick={submit}>{busy ? 'Revoking…' : 'Revoke'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
