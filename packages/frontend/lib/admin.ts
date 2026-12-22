'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { backendApi, NotaryProfile } from './api';

// ---- Administrator session. Kept apart from the notary session: the two roles never share a token.
export interface AdminSession { token: string; admin: NotaryProfile }
const ADMIN_KEY = 'admin_auth';

export function getStoredAdmin(): AdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ADMIN_KEY);
    return raw ? (JSON.parse(raw) as AdminSession) : null;
  } catch { return null; }
}
export function clearAdmin() {
  try { localStorage.removeItem(ADMIN_KEY); } catch {}
}

export async function loginAdmin(username: string, password: string): Promise<AdminSession> {
  const res = await backendApi.post('/api/auth/notary/login', { username, password });
  if (res.data.notary?.role !== 'admin') throw Object.assign(new Error('This account is not an administrator.'), { code: 'NOT_ADMIN' });
  const session = { token: res.data.accessToken, admin: res.data.notary } as AdminSession;
  try { localStorage.setItem(ADMIN_KEY, JSON.stringify(session)); } catch {}
  return session;
}

const auth = () => ({ headers: { Authorization: 'Bearer ' + (getStoredAdmin()?.token ?? '') } });

/** Redirects to the admin sign-in when there is no valid admin session. */
export function useRequireAdmin() {
  const router = useRouter();
  const [admin, setAdmin] = useState<NotaryProfile | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const s = getStoredAdmin();
    if (!s) { router.replace('/admin/login'); return; }
    backendApi.get('/api/auth/admin/me', auth())
      .then((r) => { setAdmin(r.data.admin); setReady(true); })
      .catch((err) => {
        if (err?.response) { clearAdmin(); router.replace('/admin/login?expired=1'); }
        else { setAdmin(s.admin); setReady(true); }
      });
  }, [router]);
  return { admin, ready };
}

export interface AdminOverview {
  chain: { connected: boolean; serviceKeyIsAdmin: boolean; serviceKey: string | null; paused: boolean | null };
  certificates: { inForce: number; revoked: number; open: number; refused: number; needChainRetry: number };
}
export interface AdminNotary { wallet: string; name: string | null; username: string | null; did: string | null; caProvider: string | null; canSignIn: boolean; onChainRole: boolean }
export interface AdminProfile { id: string; version: number; name: string; registered: boolean; active: boolean | null }
export interface AdminCertificate {
  id: string; kind?: 'case' | 'request'; certificateNumber: string | null; profileId: string; state: string; onChainId: string | null; createdAt: string;
  expiresAt: string | null; rejected: boolean; cancelledAt: string | null; courtRef: string | null; chainOutOfStep: boolean;
}
export interface RevokeResult { certificateNumber: string | null; revokedOnChain: boolean; onChainError?: string }

export const adminApi = {
  overview: async (): Promise<AdminOverview> => (await backendApi.get('/api/admin/overview', auth())).data,
  notaries: async (): Promise<AdminNotary[]> => (await backendApi.get('/api/admin/notaries', auth())).data,
  addNotary: async (address: string) => (await backendApi.post('/api/admin/notaries', { address }, auth())).data,
  removeNotary: async (address: string) => (await backendApi.post('/api/admin/notaries/remove', { address }, auth())).data,
  profiles: async (): Promise<AdminProfile[]> => (await backendApi.get('/api/admin/profiles', auth())).data,
  setProfileActive: async (id: string, active: boolean) => (await backendApi.post(`/api/admin/profiles/${encodeURIComponent(id)}/active`, { active }, auth())).data,
  setPaused: async (paused: boolean) => (await backendApi.post(`/api/admin/system/${paused ? 'pause' : 'unpause'}`, {}, auth())).data,
  certificates: async (): Promise<AdminCertificate[]> => (await backendApi.get('/api/admin/certificates', auth())).data,
  revoke: async (id: string, reason: string): Promise<RevokeResult> => (await backendApi.post(`/api/admin/certificates/${id}/revoke`, { reason }, auth())).data,
  courtRevoke: async (id: string, courtDecision: string, reason: string): Promise<RevokeResult> =>
    (await backendApi.post(`/api/admin/certificates/${id}/court-revoke`, { courtDecision, reason }, auth())).data,
  retryChain: async (id: string) => (await backendApi.post(`/api/admin/certificates/${id}/retry-chain`, {}, auth())).data,
};

/** The message the server gave, or a generic one. */
export function adminError(err: any): string {
  const m = err?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || err?.message || 'Something went wrong';
}
