import axios from 'axios';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
const BNEID_URL = process.env.NEXT_PUBLIC_BNEID_URL || process.env.NEXT_PUBLIC_VNEID_URL || 'http://localhost:3001';

export const bneidApi = axios.create({ baseURL: BNEID_URL });
export const vneidApi = bneidApi; // alias for backwards compatibility
export const backendApi = axios.create({ baseURL: BACKEND_URL });

// ---- Notary session (token issued by the backend after a notary signs in)
export interface NotaryProfile {
  id: string;
  username: string;
  name: string;
  did: string;
  address: string;
  caProvider: string;
}
export interface NotarySession {
  token: string;
  notary: NotaryProfile;
}
const NOTARY_KEY = 'notary_auth';

export function getStoredNotary(): NotarySession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(NOTARY_KEY);
    return raw ? (JSON.parse(raw) as NotarySession) : null;
  } catch {
    return null;
  }
}
export function storeNotary(session: NotarySession) {
  try { localStorage.setItem(NOTARY_KEY, JSON.stringify(session)); } catch {}
}
export function clearNotary() {
  try { localStorage.removeItem(NOTARY_KEY); } catch {}
}

// Send the notary token with every backend call (public endpoints simply ignore it)
backendApi.interceptors.request.use((cfg) => {
  // An explicit Authorization header (e.g. a citizen token) wins over the stored notary session
  if (cfg.headers.has('Authorization')) return cfg;
  const session = getStoredNotary();
  if (session) cfg.headers.set('Authorization', 'Bearer ' + session.token);
  return cfg;
});

// ---- Citizen access token, issued by the backend when a request is created. One token per room.
const citizenKey = (roomId: string) => `citizen_auth:${roomId}`;
export function storeCitizenToken(roomId: string, token: string) {
  try { localStorage.setItem(citizenKey(roomId), token); } catch {}
}
export function getCitizenToken(roomId: string): string | undefined {
  if (typeof window === 'undefined') return undefined;
  try { return localStorage.getItem(citizenKey(roomId)) || undefined; } catch { return undefined; }
}
const citizenAuth = (roomId: string) => {
  const t = getCitizenToken(roomId);
  return t ? { headers: { Authorization: 'Bearer ' + t } } : undefined;
};

// An expired or revoked token: drop it and send the notary back to sign in
backendApi.interceptors.response.use(
  (res) => res,
  (err) => {
    const url = String(err?.config?.url || '');
    if (err?.response?.status === 401 && getStoredNotary() && !url.includes('/auth/notary/login')) {
      clearNotary();
      if (typeof window !== 'undefined') window.location.assign('/notary/login?expired=1');
    }
    return Promise.reject(err);
  },
);

export async function loginNotary(username: string, password: string): Promise<NotarySession> {
  const res = await backendApi.post('/api/auth/notary/login', { username, password });
  return { token: res.data.accessToken, notary: res.data.notary };
}

export async function getNotaryMe(): Promise<NotaryProfile> {
  const res = await backendApi.get('/api/auth/notary/me');
  return res.data.notary;
}

// BNeID API
export async function loginBNeID(citizenId: string, otp: string) {
  const res = await bneidApi.post('/api/bneid/auth/login', { citizenId, otp });
  return res.data;
}
export const loginVNeID = loginBNeID;

export async function issueVC(accessToken: string) {
  const res = await bneidApi.post('/api/bneid/credentials/issue', {}, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  return res.data;
}

export async function getIssuerInfo() {
  const res = await bneidApi.get('/api/bneid/credentials/issuer-info');
  return res.data;
}

// Backend API

export interface WalletChallenge {
  nonce: string;
  expiresAt: number;
  typedData: { domain: any; types: Record<string, any[]>; message: Record<string, any> };
}

/** Step 1 of a request: a single-use challenge the wallet signs, tying wallet + DID + document together. */
export async function requestWalletChallenge(data: {
  citizenAddress: string;
  citizenDid: string;
  docHash: string;
  documentType: string;
}): Promise<WalletChallenge> {
  const res = await backendApi.post('/api/auth/citizen/challenge', data);
  return res.data;
}

export async function initiateNotarization(data: {
  citizenDid: string;
  citizenAddress: string;
  docHash: string;
  docName: string;
  documentType: string;
  zkpProof: { proof: any; publicSignals: string[] };
  /** BNeID-signed Verifiable Credential; the backend verifies its Ed25519 signature. Contains no age or ID number. */
  vc: any;
  /** from requestWalletChallenge, and the wallet's EIP-712 signature over it */
  nonce: string;
  walletSignature: string;
}) {
  const res = await backendApi.post('/api/notarization/initiate', data);
  return res.data; // the request (with the server-chosen videoRoomId) plus citizenToken
}

export async function recordVideoSession(requestId: string) {
  // The server seals the session from its own ledger; nothing from the client is used as evidence
  const res = await backendApi.post(`/api/notarization/${requestId}/video-session`, {});
  return res.data;
}

export async function submitCASignature(requestId: string) {
  // Signed with the notary's own CA-issued certificate, chosen by the server from the signed-in notary
  const res = await backendApi.post(`/api/notarization/${requestId}/sign`, {});
  return res.data;
}

export async function mintSBT(requestId: string) {
  const res = await backendApi.post(`/api/notarization/${requestId}/mint`, {});
  return res.data;
}

export async function getRequestByRoom(roomId: string) {
  const res = await backendApi.get(`/api/notarization/room/${roomId}`, citizenAuth(roomId));
  return res.data;
}

export async function getNotarizationRequest(requestId: string) {
  const res = await backendApi.get(`/api/notarization/${requestId}`);
  return res.data;
}

export async function verifyByTokenId(tokenId: string) {
  const res = await backendApi.get(`/api/notarization/verify/${tokenId}`);
  return res.data;
}

export async function verifyByDocHash(docHash: string) {
  const res = await backendApi.get(`/api/notarization/verify/hash/${docHash}`);
  return res.data;
}

export async function getPendingRequests() {
  const res = await backendApi.get('/api/notarization/list');
  return res.data;
}

/** The document is encrypted by the server before it is stored; it must be the file the request was created for. */
export async function uploadRequestDocument(requestId: string, file: File, citizenToken: string): Promise<{ ipfsCid: string; docSize: number }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await backendApi.post(`/api/notarization/${requestId}/document`, formData, {
    headers: { Authorization: 'Bearer ' + citizenToken },
  });
  return res.data;
}

/** Notary only (uses the signed-in notary session). Returns the original document bytes. */
export async function downloadRequestDocument(requestId: string): Promise<Blob> {
  const res = await backendApi.get(`/api/notarization/${requestId}/document`, { responseType: 'blob' });
  return res.data;
}
