'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle, Info, ShieldCheck } from 'lucide-react';
import { getStoredAdmin, loginAdmin } from '@/lib/admin';

export default function AdminLogin() {
  const router = useRouter();
  const [username, setUsername] = useState('admin1');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    setExpired(new URLSearchParams(window.location.search).get('expired') === '1');
    if (getStoredAdmin()) router.replace('/admin/dashboard');
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await loginAdmin(username.trim(), password);
      router.replace('/admin/dashboard');
    } catch (err: any) {
      const status = err?.response?.status;
      setError(
        err?.code === 'NOT_ADMIN' ? err.message
          : status === 429 ? 'Too many failed attempts. Please wait a few minutes and try again.'
          : status === 401 ? 'Incorrect username or password.'
          : 'Cannot reach the server. Please check that it is running and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md glass-card rounded-xl p-8">
        <h1 className="text-2xl font-bold mb-1 flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-accent-primary" /> Administrator sign-in</h1>
        <p className="text-text-secondary text-sm mb-6">Manage notaries, transaction types, the emergency stop and revocation.</p>
        {expired && !error && (
          <div role="status" className="mb-4 flex items-start gap-2 p-3 rounded-lg border border-status-warning/40 bg-status-warning/10 text-status-warning text-sm">
            <Info className="w-4 h-4 mt-0.5 shrink-0" /><span>Your session has ended. Please sign in again.</span>
          </div>
        )}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="username" className="block text-sm font-medium mb-1.5">Username</label>
            <input id="username" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium mb-1.5">Password</label>
            <input id="password" type="password" className="input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <p className="text-xs text-text-secondary mt-1.5">Demo version: username admin1, password admin123.</p>
          </div>
          {error && (
            <div role="alert" className="flex items-start gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /><span>{error}</span>
            </div>
          )}
          <button type="submit" disabled={loading || !password} className="btn-primary w-full py-3">
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</> : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
