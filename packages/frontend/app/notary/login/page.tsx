'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, AlertCircle, Info } from 'lucide-react';
import { useNotaryAuth } from '@/contexts/NotaryAuthContext';

// Demo notary officers (see backend/src/modules/auth/notary-accounts.ts)
const DEMO_NOTARIES = [
  { username: 'notary1', name: 'Nguyen Thi Lan', ca: 'VNPT-CA' },
  { username: 'notary2', name: 'Tran Minh Quan', ca: 'Viettel-CA' },
];

export default function NotaryLogin() {
  const router = useRouter();
  const { notary, loaded, login } = useNotaryAuth();
  const [username, setUsername] = useState('notary1');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [next, setNext] = useState('/notary/dashboard');

  // Read ?next= and ?expired= (only allow redirects inside the notary area)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const n = params.get('next');
    if (n && n.startsWith('/notary/') && !n.startsWith('/notary/login')) setNext(n);
    setExpired(params.get('expired') === '1');
  }, []);

  // Already signed in: go straight to the workspace
  useEffect(() => {
    if (loaded && notary) router.replace(next);
  }, [loaded, notary, next, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(username.trim(), password);
      router.replace(next);
    } catch (err: any) {
      const status = err?.response?.status;
      setError(
        err?.code === 'WRONG_ROLE'
          ? err.message
          : status === 429
          ? 'Too many failed attempts. Please wait a few minutes and try again.'
          : status === 401
            ? 'Incorrect username or password.'
            : 'Cannot reach the server. Please check that it is running and try again.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-6">
        <div className="glass-card rounded-xl p-8">
          <h1 className="text-2xl font-bold mb-1">Notary sign-in</h1>
          <p className="text-text-secondary text-sm mb-6">Sign in to see and handle notarization requests.</p>

          {expired && !error && (
            <div role="status" className="mb-4 flex items-start gap-2 p-3 rounded-lg border border-status-warning/40 bg-status-warning/10 text-status-warning text-sm">
              <Info className="w-4 h-4 mt-0.5 shrink-0" />
              <span>Your session has ended. Please sign in again.</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="username" className="block text-sm font-medium mb-1.5">Username</label>
              <input
                id="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="input"
                required
              />
            </div>
            <div>
              <label htmlFor="password" className="block text-sm font-medium mb-1.5">Password</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                required
              />
              <p className="text-xs text-text-secondary mt-1.5">Demo version: the password is notary123.</p>
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={loading || !password} className="btn-primary w-full py-3">
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</> : 'Sign in'}
            </button>
          </form>
        </div>

        <div className="glass-card rounded-xl p-8">
          <h2 className="font-bold text-lg mb-1">Demo notaries</h2>
          <p className="text-sm text-text-secondary mb-4">Pick an account to fill in the username.</p>
          <div className="space-y-2">
            {DEMO_NOTARIES.map((n) => {
              const selected = n.username === username;
              return (
                <button
                  type="button"
                  key={n.username}
                  onClick={() => setUsername(n.username)}
                  className={
                    'w-full text-left p-3 rounded-lg border flex justify-between items-center gap-3 transition-colors ' +
                    (selected ? 'border-accent-primary bg-accent-primary/5' : 'border-border-default hover:bg-primary-bg')
                  }
                >
                  <div>
                    <p className="font-medium">{n.name}</p>
                    <p className="text-xs text-text-secondary">Signs with {n.ca}</p>
                  </div>
                  <span className="font-mono text-sm text-text-secondary">{n.username}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-6 text-xs text-text-secondary">
            Looking to notarize a document instead? Use the <a href="/citizen/login" className="text-accent-primary hover:underline">citizen sign-in</a>.
          </p>
        </div>
      </div>
    </div>
  );
}
