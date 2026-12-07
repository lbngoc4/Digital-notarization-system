'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Filter, RefreshCw, FileText, CheckCircle, Clock, XCircle, Video, ArrowRight, X, Copy, ChevronDown, ShieldCheck, Award, User, Calendar, PenTool } from 'lucide-react';
import { getPendingRequests } from '@/lib/api';
import { CaseQueue } from '@/components/CaseQueue';
import { useRequireNotary } from '@/lib/useRequireNotary';
import { docTypeLabel } from '@/lib/labels';

// Mock data
const mockRequests = [
  { id: 'req_001', roomId: '4b72', citizenDid: 'did:citizen:001090123456', docType: 'Property Deed', docHash: '0x3a4b7c...', status: 'pending', time: '5 mins ago' },
  { id: 'req_002', roomId: '9a1f', citizenDid: 'did:citizen:079198654321', docType: 'Power of Attorney', docHash: '0x8f2e1a...', status: 'pending', time: '12 mins ago' },
  { id: 'req_003', roomId: 'none', citizenDid: 'did:citizen:048205112233', docType: 'Business Contract', docHash: '0xc45d9b...', status: 'completed', time: '2 hours ago' },
  { id: 'req_004', roomId: 'none', citizenDid: 'did:citizen:unknown', docType: 'Will', docHash: '0x112233...', status: 'revoked', time: '1 day ago' },
];

const STEPS = [
  { title: 'Request sent', desc: 'The citizen uploads a document and confirms they are over 18.' },
  { title: 'Video check', desc: 'The notary meets the citizen online and the session is recorded.' },
  { title: 'Digital signature', desc: 'The notary signs with a digital signature from a certificate authority.' },
  { title: 'Certificate issued', desc: 'The notarization certificate is stored securely and sent to the citizen.' },
];

// Number of completed steps: 1 = only the request exists ... 4 = everything done
const progressOf = (item: { status: string; raw?: any }) => {
  switch (item.raw?.state) {
    case 'VIDEO_VERIFIED': return 2;
    case 'SIGNED_CA': return 3;
    case 'NOTARIZED_MINTED': return 4;
    default: return item.status === 'completed' ? 4 : 1;
  }
};

const statusSentence = (item: { status: string; raw?: any }) => {
  if (item.status === 'revoked') return 'Certificate has been revoked';
  switch (progressOf(item)) {
    case 4: return 'Notarization complete';
    case 3: return 'Signed, waiting for the certificate';
    case 2: return 'Video check done, waiting for signature';
    default: return 'Waiting for a notary to pick this up';
  }
};

const shortId = (v: string) => (v && v.length > 26 ? v.slice(0, 16) + '…' + v.slice(-6) : v);
const caName = (did?: string) => {
  const m = did?.match(/vnpt|viettel|misa/i);
  return m ? m[0].toUpperCase() + '-CA' : undefined;
};
const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleString('en-US') : '—');

interface RequestItem {
  id: string;
  roomId: string;
  citizenDid: string;
  docType: string;
  docHash: string;
  status: string;
  time: string;
  /** Full backend record (absent for local/sample data) */
  raw?: any;
}

export default function NotaryDashboard() {
  const router = useRouter();
  const { ready } = useRequireNotary();
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed' | 'revoked'>('all');
  const [query, setQuery] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [customRoomId, setCustomRoomId] = useState('');
  const [requests, setRequests] = useState<RequestItem[]>([]);
  const [selected, setSelected] = useState<RequestItem | null>(null);
  const [source, setSource] = useState<'backend' | 'offline'>('backend');

  const timeAgo = (iso: string) => {
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return mins < 1 ? 'Just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  };

  // Backend is the source of truth. Local/sample data is only a fallback when it is unreachable.
  const loadRequests = async () => {
    try {
      const list = await getPendingRequests();
      setRequests(
        list.map((r: any) => ({
          id: r.id,
          roomId: r.videoRoomId || 'none',
          citizenDid: r.citizenDid,
          docType: r.documentType || 'Document',
          docHash: r.docHash,
          status: r.state === 'NOTARIZED_MINTED' ? 'completed' : r.state === 'REVOKED' ? 'revoked' : 'pending',
          time: timeAgo(r.createdAt),
          raw: r,
        })),
      );
      setSource('backend');
      return;
    } catch {
      setSource('offline');
    }
    try {
      const stored = JSON.parse(localStorage.getItem('notarization_requests') || '[]');
      const all = [...stored, ...mockRequests];
      const unique = all.filter((v, i, a) => a.findIndex(t => t.roomId === v.roomId) === i);
      setRequests(unique);
    } catch {
      setRequests(mockRequests);
    }
  };

  useEffect(() => {
    if (!ready) return;
    loadRequests();

    const timer = setInterval(loadRequests, 3000);
    const handleStorage = () => loadRequests();
    window.addEventListener('storage', handleStorage);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('notarization_channel');
      bc.onmessage = () => loadRequests();
    }

    return () => {
      clearInterval(timer);
      window.removeEventListener('storage', handleStorage);
      bc?.close();
    };
  }, [ready]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    loadRequests();
    setTimeout(() => setIsRefreshing(false), 800);
  };

  const handleJoinCustomRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = customRoomId.trim();
    if (cleanId) {
      router.push(`/notary/room/${cleanId}`);
    }
  };

  const counts = {
    all: requests.length,
    pending: requests.filter((r) => r.status === 'pending').length,
    completed: requests.filter((r) => r.status === 'completed').length,
    revoked: requests.filter((r) => r.status === 'revoked').length,
  };

  const q = query.trim().toLowerCase();
  const filtered = requests.filter((r) => {
    if (filter !== 'all' && r.status !== filter) return false;
    if (!q) return true;
    return [r.docType, r.citizenDid, r.docHash, r.id, r.roomId].some((v) => v?.toLowerCase().includes(q));
  });

  const getStatusBadge = (item: RequestItem) => {
    if (item.status === 'completed') return <span className="status-badge active"><CheckCircle className="w-3 h-3" /> Completed</span>;
    if (item.status === 'revoked') return <span className="status-badge revoked"><XCircle className="w-3 h-3" /> Revoked</span>;
    return (
      <span className="status-badge pending">
        <Clock className="w-3 h-3" /> {progressOf(item) <= 1 ? 'Waiting' : 'In progress'}
      </span>
    );
  };

  if (!ready) return null; // redirecting to the sign-in page

  const tabs: { key: typeof filter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'completed', label: 'Completed' },
    { key: 'revoked', label: 'Revoked' },
  ];

  return (
    <div className="flex-1 container mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold">Notarization requests</h1>
          <Link href="/notary/certify" className="underline text-sm">Certified copies and signatures</Link>
          <p className="text-text-secondary">Track and pick up online notarization requests.</p>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:flex-none">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by document type or citizen…"
              aria-label="Search requests"
              className="input pl-9 py-2 text-sm md:w-72"
            />
          </div>
          <button
            onClick={handleRefresh}
            title="Refresh list"
            aria-label="Refresh list"
            className="p-2.5 bg-primary-card border border-border-default rounded-lg hover:bg-primary-bg transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-accent-primary' : 'text-text-secondary'}`} />
          </button>
        </div>
      </div>

      {source === 'offline' && (
        <div role="alert" className="mb-6 p-3 rounded-lg border border-status-warning/40 bg-status-warning/10 text-status-warning text-sm">
          Cannot reach the server. Showing sample data only; actions will have no effect.
        </div>
      )}

      {/* Join a room directly */}
      <form onSubmit={handleJoinCustomRoom} className="glass-card rounded-xl p-5 mb-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold flex items-center gap-2">
            <Video className="w-5 h-5 text-accent-primary" /> Join a room with a room code
          </h2>
          <p className="text-sm text-text-secondary mt-1">Enter the room code the citizen gave you to start right away.</p>
        </div>
        <div className="flex w-full md:w-auto gap-2">
          <input
            type="text"
            value={customRoomId}
            onChange={(e) => setCustomRoomId(e.target.value)}
            placeholder="e.g. 2fac43ec"
            aria-label="Room code"
            className="input font-mono text-sm md:w-56"
          />
          <button type="submit" disabled={!customRoomId.trim()} className="btn-primary text-sm shrink-0">
            Join room <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>

      <CaseQueue />

      {/* Filters */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1" role="tablist">
        {tabs.map(({ key, label }) => (
          <button
            key={key}
            role="tab"
            aria-selected={filter === key}
            onClick={() => setFilter(key)}
            className={
              'px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ' +
              (filter === key
                ? 'bg-accent-primary border-accent-primary'
                : 'bg-primary-card text-text-secondary border-border-default hover:bg-primary-bg')
            }
            style={filter === key ? { color: 'var(--on-accent)' } : undefined}
          >
            {label} <span className="opacity-70">({counts[key]})</span>
          </button>
        ))}
      </div>

      {/* List */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((req) => (
            <div key={req.id} className="glass-card rounded-xl p-5 flex flex-col h-full">
              <div className="flex justify-between items-start gap-2 mb-4">
                {getStatusBadge(req)}
                <span className="text-xs text-text-secondary whitespace-nowrap">{req.time}</span>
              </div>

              <h3 className="font-bold text-lg mb-1 flex items-center gap-2">
                <FileText className="w-4 h-4 text-accent-primary shrink-0" />
                {docTypeLabel(req.docType)}
              </h3>
              <p className="text-sm text-text-secondary mb-4">{statusSentence(req)}</p>

              <div className="bg-primary-bg rounded-lg p-3 border border-border-default mb-5">
                <p className="text-xs text-text-secondary mb-0.5">Citizen</p>
                <p className="text-sm font-medium truncate" title={req.citizenDid}>{shortId(req.citizenDid)}</p>
              </div>

              {req.status === 'pending' && req.roomId === 'none' && (
                <p className="text-xs text-text-secondary mb-3">This request has no video room yet, so it cannot be joined.</p>
              )}

              <div className="mt-auto flex gap-2">
                {req.status === 'pending' && req.roomId !== 'none' && (
                  <Link href={`/notary/room/${req.roomId}`} className="btn-primary flex-1 text-sm">
                    <Video className="w-4 h-4" /> Join room
                  </Link>
                )}
                <button onClick={() => setSelected(req)} className="btn-secondary flex-1 text-sm">
                  View details
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="py-16 text-center glass-card rounded-xl">
          <Filter className="w-10 h-10 text-text-secondary mx-auto mb-3" />
          <h3 className="text-lg font-semibold mb-1">No requests found</h3>
          <p className="text-text-secondary text-sm">
            {query || filter !== 'all' ? 'Try a different filter or search term.' : 'Requests will appear here when citizens submit them.'}
          </p>
        </div>
      )}

      {selected && (() => {
        const done = progressOf(selected);
        const revoked = selected.status === 'revoked';
        const raw = selected.raw;
        const ca = caName(raw?.notaryDid);
        const techRows: [string, string | undefined][] = [
          ['Request ID', selected.id],
          ['Video room code', selected.roomId !== 'none' ? selected.roomId : undefined],
          ['Document fingerprint (SHA-256)', selected.docHash],
          ['Citizen identifier (DID)', selected.citizenDid],
          ['Citizen wallet', raw?.citizenAddress],
          ['Blockchain request ID', raw?.onChainId],
          ['Video session fingerprint', raw?.videoSessionHash],
          ['Notary identifier (DID)', raw?.notaryDid],
          ['CA digital signature', raw?.caSignature],
          ['Certificate number', raw?.certificateNumber],
          ['Certificate token ID (on-chain)', raw?.sbtTokenId],
        ];
        const summary = [
          { icon: User, label: 'Citizen', value: shortId(selected.citizenDid) },
          { icon: Calendar, label: 'Request date', value: fmtDate(raw?.createdAt) },
          { icon: PenTool, label: 'Notary', value: raw?.notaryDid ? (ca ? 'Signed via ' + ca : 'Accepted') : 'Not accepted yet' },
          { icon: Award, label: 'Certificate', value: raw?.sbtTokenId ? 'No. ' + (raw.certificateNumber || '#' + raw.sbtTokenId) : 'Not issued yet' },
        ];
        const statusColor = revoked ? 'text-status-error' : done === 4 ? 'text-status-success' : 'text-status-warning';
        return (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
            <div
              className="bg-primary-card w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-border-default shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="p-6 pb-4 flex justify-between items-start gap-4">
                <div className="flex gap-3">
                  <div className="w-11 h-11 shrink-0 rounded-xl bg-accent-primary/10 text-accent-primary flex items-center justify-center">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xl font-bold leading-tight">{docTypeLabel(selected.docType)}</h3>
                    <p className={'text-sm mt-1 font-medium ' + statusColor}>{statusSentence(selected)}</p>
                  </div>
                </div>
                <button onClick={() => setSelected(null)} title="Close" className="p-1.5 rounded-lg hover:bg-border-default">
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Summary */}
              <div className="px-6 grid grid-cols-2 gap-3">
                {summary.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="bg-primary-bg rounded-xl p-3 border border-border-default">
                    <p className="text-xs text-text-secondary flex items-center gap-1.5 mb-1"><Icon className="w-3.5 h-3.5" /> {label}</p>
                    <p className="text-sm font-medium truncate" title={value}>{value}</p>
                  </div>
                ))}
              </div>

              {/* Progress */}
              <div className="px-6 pt-6">
                <h4 className="text-sm font-bold mb-3">Notarization progress</h4>
                <ol>
                  {STEPS.map((st, i) => {
                    const isDone = i < done;
                    const isCurrent = i === done && !revoked && done < 4;
                    const dot = isDone
                      ? 'bg-status-success border-status-success'
                      : isCurrent
                        ? 'bg-accent-primary/15 text-accent-primary border-accent-primary'
                        : 'bg-primary-bg text-text-secondary border-border-default';
                    return (
                      <li key={st.title} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <div className={'w-6 h-6 rounded-full flex items-center justify-center text-xs border ' + dot} style={isDone ? { color: 'var(--on-accent)' } : undefined}>
                            {isDone ? '✓' : i + 1}
                          </div>
                          {i < STEPS.length - 1 && (
                            <div className={'w-0.5 flex-1 min-h-[18px] ' + (i < done - 1 ? 'bg-status-success' : 'bg-border-default')} />
                          )}
                        </div>
                        <div className="pb-4">
                          <p className={'text-sm font-medium ' + (isDone || isCurrent ? '' : 'text-text-secondary')}>
                            {st.title}
                            {isCurrent && <span className="ml-2 text-xs text-accent-primary">Waiting</span>}
                          </p>
                          <p className="text-xs text-text-secondary">{st.desc}</p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
                {revoked && (
                  <p className="mb-4 text-sm text-status-error bg-status-error/10 border border-status-error/30 rounded-lg p-3">
                    This certificate has been revoked and is no longer valid.
                  </p>
                )}
              </div>

              {/* Actions */}
              <div className="px-6 pb-4 flex gap-3">
                {selected.status === 'pending' && selected.roomId !== 'none' && (
                  <Link href={'/notary/room/' + selected.roomId} className="btn-primary flex-1 py-2.5 text-sm flex justify-center items-center gap-2">
                    <Video className="w-4 h-4" /> Join notarization room
                  </Link>
                )}
                {raw?.sbtTokenId && (
                  <Link href={`/verify?q=${encodeURIComponent(raw.certificateNumber || raw.sbtTokenId)}`} className="btn-primary flex-1 py-2.5 text-sm flex justify-center items-center gap-2">
                    <ShieldCheck className="w-4 h-4" /> Verify certificate {raw.certificateNumber || `#${raw.sbtTokenId}`}
                  </Link>
                )}
                <button onClick={() => setSelected(null)} className="btn-secondary flex-1 py-2.5 text-sm">Close</button>
              </div>

              {/* Technical details, collapsed by default */}
              <details className="group border-t border-border-default">
                <summary className="px-6 py-3 cursor-pointer text-sm text-text-secondary hover:text-text-primary flex items-center justify-between list-none">
                  Technical details (for verification)
                  <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
                </summary>
                <div className="px-6 pb-6 space-y-2">
                  {techRows.map(([label, value]) =>
                    value ? (
                      <div key={label} className="bg-primary-bg rounded-lg p-2.5 border border-border-default flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] text-text-secondary mb-0.5">{label}</p>
                          <p className="font-mono text-xs text-text-primary break-all">{value}</p>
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
          </div>
        );
      })()}
    </div>
  );
}
