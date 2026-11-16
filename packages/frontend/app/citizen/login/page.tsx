'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useVC, VerifiableCredential } from '@/contexts/VCContext';
import { Loader2, AlertCircle } from 'lucide-react';
import { loginBNeID, issueVC } from '@/lib/api';

// Same demo citizens as the mock BNeID issuer (packages/mock-vneid-issuer/src/data/mock-citizens.ts)
const DEMO_CITIZENS = [
  { id: '001085012345', name: 'Nguyen Van An', yob: 1985 },
  { id: '079090023456', name: 'Tran Thi Binh', yob: 1990 },
  { id: '031080034567', name: 'Le Duc Cuong', yob: 1980 },
  { id: '001096045678', name: 'Pham Thi Dung', yob: 1996 },
  { id: '025088056789', name: 'Hoang Minh Em', yob: 1988 },
  { id: '001012067890', name: 'Vu Gia Bao (under 18)', yob: 2012 },
];

export default function CitizenLogin() {
  const router = useRouter();
  const { storeCredential } = useVC();
  const [citizenId, setCitizenId] = useState('001085012345');
  const [otp, setOtp] = useState('123456');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      // 1. Sign in with the BNeID issuer, 2. receive the identity credential it signs
      const auth = await loginBNeID(citizenId.trim(), otp);
      const issued = await issueVC(auth.accessToken);
      const vc = issued.credential as VerifiableCredential;

      storeCredential(vc, issued.holderDid || vc.credentialSubject.id, auth.accessToken, {
        citizenId: auth.citizenId,
        fullName: auth.citizenInfo.fullName,
        birthYear: auth.citizenInfo.birthYear,
      }, issued.zkAttestation ?? null);

      router.push('/citizen/wallet');
    } catch (err: any) {
      if (err?.response) {
        const msg: string = err.response.data?.error || '';
        setError(
          /OTP/i.test(msg) ? 'The OTP code is incorrect. Please check it and try again.'
            : /cong dan/i.test(msg) ? 'This ID number was not found.'
            : 'Sign-in failed. Please try again.',
        );
      } else {
        setError('Cannot reach the BNeID identity service. Please check that it is running.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-4xl grid md:grid-cols-2 gap-6">
        <div className="glass-card rounded-xl p-8">
          <h1 className="text-2xl font-bold mb-1">Sign in with BNeID</h1>
          <p className="text-text-secondary text-sm mb-6">
            Use your digital identity account to start the notarization process.
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="citizenId" className="block text-sm font-medium mb-1.5">Personal ID number</label>
              <input
                id="citizenId"
                type="text"
                inputMode="numeric"
                value={citizenId}
                onChange={(e) => setCitizenId(e.target.value)}
                placeholder="Enter 12 digits"
                className="input font-mono"
                required
              />
            </div>
            <div>
              <label htmlFor="otp" className="block text-sm font-medium mb-1.5">One-time code (OTP)</label>
              <input
                id="otp"
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter the 6-digit code"
                maxLength={6}
                className="input font-mono tracking-widest"
                required
              />
              <p className="text-xs text-text-secondary mt-1.5">Demo version: the OTP is always 123456.</p>
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 p-3 rounded-lg border border-status-error/40 bg-status-error/10 text-status-error text-sm">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" disabled={loading} className="btn-primary w-full py-3">
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Signing in…</> : 'Sign in'}
            </button>
          </form>
        </div>

        <div className="glass-card rounded-xl p-8">
          <h2 className="font-bold text-lg mb-1">Demo accounts</h2>
          <p className="text-sm text-text-secondary mb-4">Pick an account below to fill in the ID number.</p>
          <div className="space-y-2">
            {DEMO_CITIZENS.map((c) => {
              const selected = c.id === citizenId;
              return (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => setCitizenId(c.id)}
                  className={
                    'w-full text-left p-3 rounded-lg border flex justify-between items-center gap-3 transition-colors ' +
                    (selected ? 'border-accent-primary bg-accent-primary/5' : 'border-border-default hover:bg-primary-bg')
                  }
                >
                  <div>
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-text-secondary">Born {c.yob}</p>
                  </div>
                  <span className="font-mono text-sm text-text-secondary">{c.id}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
