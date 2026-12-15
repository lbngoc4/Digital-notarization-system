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
  role?: 'notary' | 'admin';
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
  // The admin console sends its own token; a notary session must never be attached to an admin call
  if (String(cfg.url || '').includes('/api/admin')) return cfg;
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
    if (err?.response?.status === 401 && getStoredNotary() && !url.includes('/auth/notary/login') && !url.includes('/api/admin') && !url.includes('/auth/admin')) {
      clearNotary();
      if (typeof window !== 'undefined') window.location.assign('/notary/login?expired=1');
    }
    return Promise.reject(err);
  },
);

export async function loginNotary(username: string, password: string): Promise<NotarySession> {
  const res = await backendApi.post('/api/auth/notary/login', { username, password });
  // An administrator signs in on the admin page: the same account must not open the notary workspace
  if (res.data.notary?.role === 'admin') throw Object.assign(new Error('This is an administrator account. Use the administrator sign-in.'), { code: 'WRONG_ROLE' });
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

// ---- Multi-party cases (a case runs under a profile = the kind of transaction)

export interface CaseParty {
  id: string;
  position: number;
  role: string;
  address: string;
  did?: string | null;
  status: 'INVITED' | 'JOINED';
  videoRoomId: string;
  signed: boolean;
  signedAt?: string | null;
  hasPhoto?: boolean;
}
export interface CaseCheck { id: string; kind: string; source: string; result: string; detail?: string | null; by?: string | null; checkedAt: string }
export interface CaseView {
  id: string;
  profileId: string;
  state: 'INITIATED' | 'VIDEO_VERIFIED' | 'SIGNED_CA' | 'NOTARIZED_MINTED' | 'REVOKED';
  docHash: string;
  docName?: string;
  ipfsCid?: string | null;
  expiresAt?: string | null;
  certificateNumber?: string | null;
  sbtTokenId?: string | null;
  signedCount: number;
  /** The notary refused the case: no more steps, reason shown to the parties */
  rejected?: boolean;
  rejectReason?: string | null;
  /** The office seal and the time-stamp have been made */
  sealed?: boolean;
  assetRef?: string | null;
  amendsCaseId?: string | null;
  amendKind?: string | null;
  cancelledAt?: string | null;
  courtRef?: string | null;
  channel?: string;
  urgent?: boolean;
  needsWitness?: boolean;
  checks?: CaseCheck[];
  /** Cases with a public notice: when it ends, whether the commune confirmed it, what holds the case, complaints */
  notice?: {
    endsAt?: string | null;
    confirmedAt?: string | null;
    location?: string | null;
    blocked: string | null;
    complaints: { id: string; createdAt: string; resolvedAt?: string | null; outcome?: string | null; text?: string; contact?: string | null; note?: string | null }[];
  } | null;
  pageCount?: number;
  parties: CaseParty[];
  profile?: { id: string; name: string; signing: 'SEQUENTIAL' | 'PARALLEL'; partySignatures: boolean; roles: { name: string; label: string; min: number; max: number }[]; requiredAttestations?: string[]; sealedRecord?: boolean };
  room?: { position: number; role: string };
}
export interface CaseProfileInfo {
  id: string;
  version: number;
  name: string;
  description: string;
  legalBasis: string[];
  roles: { name: string; label: string; min: number; max: number }[];
  signing: 'SEQUENTIAL' | 'PARALLEL';
  partySignatures: boolean;
  requiredDocuments: string[];
  hash: string;
  /** Profiles about an asset: the case names it and the registry is consulted */
  assetRef?: { kind: string; label: string; ownerRoles: string[] };
  signPerPage?: boolean;
  /** Channels the transaction may run in; the contract enforces it */
  channels: ('IN_PERSON' | 'E_DIRECT' | 'E_REMOTE')[];
  sealedRecord?: boolean;
  requiredAttestations?: string[];
  witnessRole?: string;
  urgentValidityDays?: number;
  noticePeriodDays?: number;
}

/** A party's access to ONE case: the token and the party's own video room. */
const caseKey = (caseId: string) => `case_access:${caseId}`;
export function storeCaseAccess(caseId: string, access: { token: string; roomId: string }) {
  try { localStorage.setItem(caseKey(caseId), JSON.stringify(access)); } catch {}
}
export function getCaseAccess(caseId: string): { token: string; roomId: string } | null {
  if (typeof window === 'undefined') return null;
  try { const raw = localStorage.getItem(caseKey(caseId)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
const caseAuth = (caseId: string) => {
  const a = getCaseAccess(caseId);
  return a ? { headers: { Authorization: 'Bearer ' + a.token } } : undefined;
};

export async function listCaseProfiles(): Promise<CaseProfileInfo[]> {
  return (await backendApi.get('/api/cases/profiles')).data;
}

export async function createCase(data: {
  profileId: string;
  docHash: string;
  docName: string;
  expiresAt?: string;
  assetRef?: string;
  amendsCaseId?: string;
  amendKind?: 'AMEND' | 'CANCEL';
  channel?: string;
  urgent?: boolean;
  needsWitness?: boolean;
  parties: { role: string; address: string }[];
  citizenDid: string;
  zkpProof: { proof: any; publicSignals: string[] };
  vc: any;
  nonce: string;
  walletSignature: string;
}): Promise<CaseView & { citizenToken: string }> {
  return (await backendApi.post('/api/cases', data)).data;
}

export async function getCaseInvitation(caseId: string) {
  return (await backendApi.get(`/api/cases/${caseId}/invitation`)).data as {
    id: string; profileId: string; profileName: string; docHash: string; docName?: string; state: string; expiresAt?: string | null;
    seats: { position: number; role: string; address: string; status: string }[];
  };
}

export async function joinCase(caseId: string, data: {
  citizenAddress: string; citizenDid: string; zkpProof: { proof: any; publicSignals: string[] }; vc: any; nonce: string; walletSignature: string;
}): Promise<CaseView & { citizenToken: string }> {
  return (await backendApi.post(`/api/cases/${caseId}/join`, data)).data;
}

/** As a party (uses the stored case token) or as the signed-in notary. */
export async function getCase(caseId: string): Promise<CaseView> {
  return (await backendApi.get(`/api/cases/${caseId}`, caseAuth(caseId))).data;
}
export async function getCaseByRoom(caseId: string, roomId: string): Promise<CaseView> {
  return (await backendApi.get(`/api/cases/room/${roomId}`, caseAuth(caseId))).data;
}
export async function listCases(): Promise<CaseView[]> {
  return (await backendApi.get('/api/cases/list')).data;
}
export async function uploadCaseDocument(caseId: string, file: File, token: string) {
  const formData = new FormData();
  formData.append('file', file);
  return (await backendApi.post(`/api/cases/${caseId}/document`, formData, { headers: { Authorization: 'Bearer ' + token } })).data;
}
/** Party (stored token) or notary: the original document bytes. */
export async function downloadCaseDocument(caseId: string): Promise<Blob> {
  return (await backendApi.get(`/api/cases/${caseId}/document`, { ...caseAuth(caseId), responseType: 'blob' })).data;
}
export async function getCaseSigning(caseId: string) {
  return (await backendApi.get(`/api/cases/${caseId}/signing`, caseAuth(caseId))).data as {
    position: number; role: string; open: boolean; alreadySigned: boolean; yourTurn: boolean; photoTaken: boolean;
    pages?: { count: number; hashes: string[] };
    pagesTypedData?: { domain: any; types: Record<string, any[]>; message: Record<string, any> };
    typedData: { domain: any; types: Record<string, any[]>; message: Record<string, any> };
  };
}
export async function submitCaseSignature(caseId: string, signature: string, pagesSignature?: string): Promise<CaseView> {
  return (await backendApi.post(`/api/cases/${caseId}/signatures`, { signature, pagesSignature }, caseAuth(caseId))).data;
}
/** The photo of the party at the moment of signing (JPEG or PNG), taken with the party's own token. */
export async function uploadSigningPhoto(caseId: string, file: Blob) {
  const formData = new FormData();
  formData.append('file', file, 'signer.jpg');
  return (await backendApi.post(`/api/cases/${caseId}/evidence`, formData, caseAuth(caseId))).data;
}
/** As the notary (any party) or as the party (own photo). */
export async function downloadSigningPhoto(caseId: string, position: number): Promise<Blob> {
  return (await backendApi.get(`/api/cases/${caseId}/evidence/${position}`, { ...caseAuth(caseId), responseType: 'blob' })).data;
}
export const runCaseChecks = async (caseId: string) => (await backendApi.post(`/api/cases/${caseId}/checks`, {})).data as { ok: boolean; problem: string | null; checks: CaseCheck[] };
export const rejectCase = async (caseId: string, reason: string) => (await backendApi.post(`/api/cases/${caseId}/reject`, { reason })).data as CaseView;
export const attestCase = async (caseId: string, kind: string, passed: boolean, note?: string) => (await backendApi.post(`/api/cases/${caseId}/attest`, { kind, passed, note })).data as CaseView;
export interface PublicNotice {
  id: string; profileName: string; subject: { label: string | null; ref: string | null }; partyCount: number; roles: string[];
  state: string; refused: boolean; postedAt: string; endsAt: string | null; periodOver: boolean; confirmedAt: string | null;
  location: string | null; openComplaints: number; onHold: boolean;
}
export const getPublicNotice = async (caseId: string) => (await backendApi.get(`/api/cases/${caseId}/notice`)).data as PublicNotice;
export const fileComplaint = async (caseId: string, text: string, contact?: string) => (await backendApi.post(`/api/cases/${caseId}/notice/complaints`, { text, contact })).data;
export const confirmNoticeAsCommune = async (caseId: string, key: string, location: string) =>
  (await backendApi.post(`/api/cases/${caseId}/notice/confirm`, { location }, { headers: { 'x-commune-key': key } })).data as PublicNotice;
export const resolveComplaint = async (caseId: string, complaintId: string, outcome: 'DISMISSED' | 'UPHELD', note: string) =>
  (await backendApi.post(`/api/cases/${caseId}/notice/complaints/${complaintId}/resolve`, { outcome, note })).data as CaseView;
export const issueCaseCopy = async (caseId: string) => (await backendApi.post(`/api/cases/${caseId}/copies`, {}, caseAuth(caseId))).data as { number: string; issuedAt: string };

export interface Certification {
  id?: string; number: string; kind: 'COPY' | 'SIGNATURE'; docHash: string; docName?: string; documentKind?: string | null; pageCount?: number | null;
  notaryDid: string; issuedAt?: string; createdAt?: string; anchored: boolean; batchId?: number | null; intact?: boolean;
  anchor?: { batchId: number; root?: string; count?: number; anchoredAt?: number; proofValid: boolean; error?: string } | null;
}
export const certificationRules = async () => (await backendApi.get('/api/certifications/rules')).data as { signatureAllowed: string[]; signatureBlocked: string[] };
export const listCertifications = async () => (await backendApi.get('/api/certifications')).data as Certification[];
export const certifyCopy = async (b: { docHash: string; docName: string; pageCount: number; originalSighted: boolean }) => (await backendApi.post('/api/certifications/copy', b)).data as Certification;
export const certifySignature = async (b: { docHash: string; docName: string; documentKind: string; signerDid: string; signedInPresence: boolean }) => (await backendApi.post('/api/certifications/signature', b)).data as Certification;
export const anchorCertifications = async () => (await backendApi.post('/api/certifications/anchor', {})).data as { batchId: number; count: number; root: string };
export const verifyCertification = async (number: string) => (await backendApi.get(`/api/certifications/verify/${encodeURIComponent(number)}`)).data as Certification;
export const sealCaseVideo = async (caseId: string) => (await backendApi.post(`/api/cases/${caseId}/video-session`, {})).data;
export const signCaseAsNotary = async (caseId: string) => (await backendApi.post(`/api/cases/${caseId}/sign`, {})).data;
export const mintCase = async (caseId: string) => (await backendApi.post(`/api/cases/${caseId}/mint`, {})).data;
