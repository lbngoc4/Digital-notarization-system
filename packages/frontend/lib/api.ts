import axios from 'axios';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3000';
const BNEID_URL = process.env.NEXT_PUBLIC_BNEID_URL || process.env.NEXT_PUBLIC_VNEID_URL || 'http://localhost:3001';

export const bneidApi = axios.create({ baseURL: BNEID_URL });
export const vneidApi = bneidApi; // alias for backwards compatibility
export const backendApi = axios.create({ baseURL: BACKEND_URL });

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
export async function initiateNotarization(data: {
  citizenDid: string;
  citizenAddress: string;
  docHash: string;
  docName: string;
  documentType: string;
  zkpProof: any;
  publicSignals: string[];
  citizenIdCommitmentHash: string;
}) {
  const res = await backendApi.post('/api/notarization/initiate', data);
  return res.data;
}

export async function recordVideoSession(requestId: string, data: { videoSessionHash: string }) {
  const res = await backendApi.post(`/api/notarization/${requestId}/video-session`, data);
  return res.data;
}

export async function submitCASignature(requestId: string, data: { caSignature: string; notaryAddress: string; notaryDid: string }) {
  const res = await backendApi.post(`/api/notarization/${requestId}/sign`, data);
  return res.data;
}

export async function mintSBT(requestId: string) {
  const res = await backendApi.post(`/api/notarization/${requestId}/mint`, {});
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

export async function uploadDocument(file: File): Promise<{ docHash: string; ipfsCid: string; fileName: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await backendApi.post('/api/document/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  });
  return res.data;
}

export async function generateProof(citizenId: string, birthYear: number, accessToken: string) {
  const res = await backendApi.post('/api/identity/generate-proof', { citizenId, birthYear, accessToken });
  return res.data;
}
