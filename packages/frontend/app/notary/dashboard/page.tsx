'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Filter, RefreshCw, FileText, CheckCircle, Clock, XCircle, Video, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';

// Mock data
const mockRequests = [
  { id: 'req_001', roomId: '4b72', citizenDid: 'did:citizen:001090123456', docType: 'Property Deed', docHash: '0x3a4b7c...', status: 'pending', time: '5 mins ago' },
  { id: 'req_002', roomId: '9a1f', citizenDid: 'did:citizen:079198654321', docType: 'Power of Attorney', docHash: '0x8f2e1a...', status: 'pending', time: '12 mins ago' },
  { id: 'req_003', roomId: 'none', citizenDid: 'did:citizen:048205112233', docType: 'Business Contract', docHash: '0xc45d9b...', status: 'completed', time: '2 hours ago' },
  { id: 'req_004', roomId: 'none', citizenDid: 'did:citizen:unknown', docType: 'Will', docHash: '0x112233...', status: 'revoked', time: '1 day ago' },
];

export default function NotaryDashboard() {
  const router = useRouter();
  const [filter, setFilter] = useState('All');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [customRoomId, setCustomRoomId] = useState('');
  const [requests, setRequests] = useState(mockRequests);

  const loadRequests = () => {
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
    loadRequests();

    const handleStorage = () => loadRequests();
    window.addEventListener('storage', handleStorage);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel('notarization_channel');
      bc.onmessage = () => loadRequests();
    }

    return () => {
      window.removeEventListener('storage', handleStorage);
      bc?.close();
    };
  }, []);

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

  const filtered = requests.filter(r => {
    if (filter === 'All') return true;
    return r.status.toLowerCase() === filter.toLowerCase();
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending': return <span className="status-badge pending flex items-center gap-1 w-fit"><Clock className="w-3 h-3" /> PENDING</span>;
      case 'completed': return <span className="status-badge active flex items-center gap-1 w-fit"><CheckCircle className="w-3 h-3" /> COMPLETED</span>;
      case 'revoked': return <span className="status-badge revoked flex items-center gap-1 w-fit"><XCircle className="w-3 h-3" /> REVOKED</span>;
      default: return null;
    }
  };

  return (
    <div className="flex-1 container mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <h1 className="text-3xl font-bold">Notary Officer Dashboard</h1>
          <p className="text-text-secondary">Quản lý và tiếp nhận các phiên công chứng số trực tuyến.</p>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-secondary" />
            <input 
              type="text" 
              placeholder="Search DID or Hash..." 
              className="bg-primary-bg border border-border-default rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-accent-primary"
            />
          </div>
          <button 
            onClick={handleRefresh}
            title="Làm mới danh sách"
            className="p-2 bg-primary-card border border-border-default rounded-lg hover:bg-border-default transition-colors"
          >
            <RefreshCw className={`w-5 h-5 ${isRefreshing ? 'animate-spin text-accent-primary' : 'text-text-secondary'}`} />
          </button>
        </div>
      </div>

      {/* Quick Join Room Card */}
      <div className="glass-card rounded-2xl p-5 border border-accent-primary/30 mb-8 bg-gradient-to-r from-accent-primary/10 via-primary-card to-accent-secondary/10 flex flex-col md:flex-row items-center justify-between gap-4 shadow-lg shadow-accent-primary/5">
        <div>
          <h3 className="font-bold text-white flex items-center gap-2 text-base">
            <Video className="w-5 h-5 text-accent-primary" />
            Vào phòng trực tiếp bằng Room ID (Direct Room Join)
          </h3>
          <p className="text-sm text-text-secondary mt-1">
            Nhập mã phòng do công dân gửi để mở ngay phiên làm việc WebRTC.
          </p>
        </div>
        <form onSubmit={handleJoinCustomRoom} className="flex w-full md:w-auto gap-2">
          <input
            type="text"
            value={customRoomId}
            onChange={(e) => setCustomRoomId(e.target.value)}
            placeholder="Nhập mã Room ID (vd: 2fac43ec)..."
            className="bg-primary-bg border border-border-default rounded-xl px-4 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-accent-primary w-full md:w-72"
          />
          <button
            type="submit"
            disabled={!customRoomId.trim()}
            className="btn-primary py-2.5 px-6 text-sm flex items-center gap-2 shrink-0 disabled:opacity-50"
          >
            Vào phòng <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {['All', 'Pending', 'Completed', 'Revoked'].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
              filter === f 
                ? 'bg-accent-primary text-white border-transparent' 
                : 'bg-primary-bg text-text-secondary border border-border-default hover:border-slate-500'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Grid */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((req, i) => (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              key={req.id} 
              className="glass-card rounded-2xl p-5 border border-border-default hover:border-accent-primary/50 transition-colors flex flex-col h-full"
            >
              <div className="flex justify-between items-start mb-4">
                {getStatusBadge(req.status)}
                <span className="text-xs text-text-secondary">{req.time}</span>
              </div>
              
              <div className="mb-4">
                <h3 className="font-bold text-lg mb-1 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-accent-primary" />
                  {req.docType}
                </h3>
                <p className="text-xs text-text-secondary font-mono truncate">{req.docHash}</p>
              </div>
              
              <div className="bg-primary-bg rounded-lg p-3 border border-border-default mb-6">
                <p className="text-xs text-text-secondary uppercase tracking-wider mb-1">Citizen DID</p>
                <p className="text-sm font-mono text-slate-300 truncate">{req.citizenDid}</p>
              </div>
              
              <div className="mt-auto">
                {req.status === 'pending' ? (
                  <Link 
                    href={`/notary/room/${req.roomId}`}
                    className="btn-primary w-full py-2.5 flex justify-center items-center gap-2"
                  >
                    <Video className="w-4 h-4" /> Join Session
                  </Link>
                ) : (
                  <button className="btn-secondary w-full py-2.5">
                    View Details
                  </button>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="py-20 text-center glass-card rounded-2xl border border-border-default">
          <Filter className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-xl font-medium mb-2">No requests found</h3>
          <p className="text-text-secondary">Try changing your filters or refreshing the page.</p>
        </div>
      )}
    </div>
  );
}
