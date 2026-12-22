/*
 * End-to-end check against running services (hardhat node, mock issuer, backend), real ZK proofs:
 *   npm run dev:issuer / dev:backend, `hardhat node`, contracts:deploy, then:
 *   npx ts-node --transpile-only packages/backend/test/e2e-flow.ts
 */
import axios from 'axios';
import { ethers } from 'ethers';
import { createHash, randomBytes } from 'crypto';
import { spawnSync } from 'child_process';
import { io, Socket } from 'socket.io-client';
import * as fs from 'fs';
import * as path from 'path';
import { ZKProver } from '../../zkp-circuits/src/prover';

const ISSUER = process.env.ISSUER_URL || 'http://localhost:3001';
const API = process.env.API_URL || 'http://localhost:3000';
const RPC = process.env.RPC_URL || 'http://127.0.0.1:8545';
const MIN_SESSION = Number(process.env.MIN_VIDEO_SESSION_SECONDS || 10);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Join a signaling room; resolves with the server's verdict. */
function join(role: 'citizen' | 'notary', roomId: string, extra: { token?: string } = {}): Promise<{ socket: Socket; ok: boolean; reason?: string }> {
  return new Promise((resolve) => {
    const socket = io(`${API}/signaling`, { transports: ['websocket'] });
    const done = (ok: boolean, reason?: string) => resolve({ socket, ok, reason });
    socket.on('room-state', () => done(true));
    socket.on('join-error', (e: any) => done(false, e.reason));
    socket.on('connect', () => socket.emit('join-room', { roomId, role, ...extra }));
    setTimeout(() => done(false, 'timeout'), 8000);
  });
}
const upload = (socket: Socket, index: number) =>
  new Promise<any>((resolve) => socket.emit('stream-chunk', { chunkIndex: index, chunk: randomBytes(4096) }, resolve));

let failures = 0;
let ROOM = '';
const check = (name: string, ok: boolean, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};
const status = async (p: Promise<any>) => {
  try { return { status: (await p).status, data: undefined as any }; }
  catch (e: any) { return { status: e.response?.status ?? 0, data: e.response?.data }; }
};

async function main() {
  const provider = new ethers.JsonRpcProvider(RPC);
  const accounts = await provider.listAccounts();
  const citizenAddr = accounts[3].address, otherAddr = accounts[4].address;
  // Hardhat's well-known dev mnemonic: the citizen controls account #3, the "attacker" account #4
  const MNEMONIC = 'test test test test test test test test test test test junk';
  const walletAt = (i: number) => ethers.HDNodeWallet.fromPhrase(MNEMONIC, undefined, `m/44'/60'/0'/0/${i}`);
  const citizenWallet = walletAt(3), otherWallet = walletAt(4);

  // 1. BNeID login + VC + ZK attestation
  const login = (await axios.post(`${ISSUER}/api/bneid/auth/login`, { citizenId: '001085012345', otp: '123456' })).data;
  const issued = (await axios.post(`${ISSUER}/api/bneid/credentials/issue`, {}, { headers: { Authorization: `Bearer ${login.accessToken}` } })).data;
  check('issuer returns VC and ZK attestation', !!issued.credential && !!issued.zkAttestation);

  // 1b. data minimisation: what goes to the backend (the VC) carries no age, ID number, ID hash or address
  const vcJson = JSON.stringify(issued.credential);
  const leaked = ['birthYear', 'isAbove18', 'citizenIdHash', 'address', '001085012345', '1985'].filter((t) => vcJson.includes(t));
  check('VC sent to the backend leaks no birth year / ID number / address', leaked.length === 0, leaked.join(','));

  // 1c. hardening: CORS only for the configured frontend, security headers, login throttling, safe production startup
  const evil = await axios.get(`${API}/api/auth/notary/me`, { headers: { Origin: 'http://evil.example' }, validateStatus: () => true });
  check('a foreign website origin gets no CORS permission', evil.headers['access-control-allow-origin'] === undefined, String(evil.headers['access-control-allow-origin']));
  const friendly = await axios.get(`${API}/api/auth/notary/me`, { headers: { Origin: 'http://localhost:3002' }, validateStatus: () => true });
  check('the configured frontend origin is allowed', friendly.headers['access-control-allow-origin'] === 'http://localhost:3002');
  const issuerEvil = await axios.get(`${ISSUER}/health`, { headers: { Origin: 'http://evil.example' } });
  check('the issuer also refuses foreign origins', issuerEvil.headers['access-control-allow-origin'] === undefined);
  check('security headers are set (helmet)', evil.headers['x-content-type-options'] === 'nosniff');

  let issuerLimited = 0;
  for (let i = 0; i < 12; i++) {
    const r = await status(axios.post(`${ISSUER}/api/bneid/auth/login`, { citizenId: '025088056789', otp: '000000' }));
    if (r.status === 429) issuerLimited++;
  }
  check('repeated wrong OTPs are throttled by the issuer (429)', issuerLimited > 0);
  const stillOk = await status(axios.post(`${ISSUER}/api/bneid/auth/login`, { citizenId: '001085012345', otp: '123456' }));
  check('throttling is per citizen: others can still sign in', stillOk.status === 200 || stillOk.status === 201);

  const backendDir = path.join(__dirname, '..');
  const prodStart = spawnSync(process.execPath, [require.resolve('ts-node/dist/bin.js'), '--transpile-only', 'src/main.ts'], {
    cwd: backendDir, encoding: 'utf8', timeout: 90_000,
    env: { PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, NODE_ENV: 'production', PORT: '3199' },
  });
  const out = (prodStart.stderr || '') + (prodStart.stdout || '');
  check('production refuses to start without secrets', prodStart.status === 1 && /Refusing to start/.test(out) && /JWT_SECRET/.test(out) && /PRIVATE_KEY/.test(out), `exit=${prodStart.status}`);

  // 2. real proof, generated like the browser does
  const prover = new ZKProver();
  await prover.init();
  const proofFor = (addr: string, att = issued.zkAttestation) => prover.generateProof({
    attestation: att, secret: '123456789012345678901234567890', currentYear: new Date().getUTCFullYear(), holderAddress: addr,
  });
  const pkg = await proofFor(citizenAddr);
  // Fresh documents each run: a document can have only one active notarization
  const MARKER = 'GIAY-UY-QUYEN-NOI-DUNG-NHAY-CAM';
  const DOC_BYTES = Buffer.concat([Buffer.from(MARKER), randomBytes(3000)]);
  const DOC_A = '0x' + createHash('sha256').update(DOC_BYTES).digest('hex'), DOC_B = '0x' + randomBytes(32).toString('hex');
  /** Build a request exactly like the browser: get a challenge, sign it with a wallet, attach nonce + signature. */
  const signedBody = async (p: any, o: { addr?: string; signer?: ethers.Signer; did?: string; vc?: any; docHash?: string } = {}) => {
    const f = {
      citizenAddress: o.addr ?? citizenAddr,
      citizenDid: o.did ?? issued.credential.credentialSubject.id,
      docHash: o.docHash ?? DOC_A,
      documentType: 'POWER_OF_ATTORNEY',
    };
    const ch = (await axios.post(`${API}/api/auth/citizen/challenge`, f)).data;
    const { domain, types, message } = ch.typedData;
    const walletSignature = await (o.signer ?? citizenWallet).signTypedData(domain, types, message);
    return { ...f, docName: 'e2e.pdf', zkpProof: { proof: p.proof, publicSignals: p.publicSignals }, vc: o.vc ?? issued.credential, nonce: ch.nonce, walletSignature };
  };
  const post = (b: any, headers: any = {}) => status(axios.post(`${API}/api/notarization/initiate`, b, { headers }));

  // 3. attacks are rejected
  const tampered = JSON.parse(JSON.stringify(pkg)); tampered.proof.pi_a[0] = (BigInt(tampered.proof.pi_a[0]) + 1n).toString();
  check('tampered proof rejected (400)', (await post(await signedBody(tampered))).status === 400);
  check('proof replayed for another wallet rejected (400)', (await post(await signedBody(pkg, { addr: otherAddr, signer: otherWallet }))).status === 400);
  const noProof = await signedBody(pkg); (noProof as any).zkpProof = { proof: {}, publicSignals: [] };
  check('empty proof rejected (400)', (await post(noProof)).status === 400);

  // 3a. input validation and wallet authentication on the public entry point
  check('empty body rejected by validation (400)', (await post({})).status === 400);
  check('malformed document hash rejected by validation (400)', (await post({ ...(await signedBody(pkg)), docHash: 'abc' })).status === 400);
  const noZk = await signedBody(pkg); delete (noZk as any).zkpProof;
  check('missing proof is a 400, not a server error', (await post(noZk)).status === 400);
  check('request without a wallet signature rejected (400)', (await post({ ...(await signedBody(pkg)), walletSignature: undefined, nonce: undefined })).status === 400);
  const spoof = await post(await signedBody(pkg, { signer: otherWallet }));
  check("someone else's wallet signing for the citizen's address rejected (400)", spoof.status === 400, JSON.stringify(spoof.data?.message || ''));

  // 3b. a minor cannot borrow an adult's proof, even with the proof re-targeted at the minor's wallet
  const minorLogin = (await axios.post(`${ISSUER}/api/bneid/auth/login`, { citizenId: '001012067890', otp: '123456' })).data;
  const minorIssued = (await axios.post(`${ISSUER}/api/bneid/credentials/issue`, {}, { headers: { Authorization: `Bearer ${minorLogin.accessToken}` } })).data;
  let minorCanProve = true;
  try { await proofFor(otherAddr, minorIssued.zkAttestation); } catch { minorCanProve = false; }
  check('minor cannot produce an age proof', !minorCanProve);
  const adultProofForMinorWallet = await proofFor(otherAddr);
  const borrowed = await signedBody(adultProofForMinorWallet, { addr: otherAddr, signer: otherWallet, did: minorIssued.credential.credentialSubject.id, vc: minorIssued.credential });
  const borrowedRes = await post(borrowed);
  check('minor using an adult proof with their own credential rejected (400)', borrowedRes.status === 400, JSON.stringify(borrowedRes.data?.message || ''));

  // 4. honest request goes through, on-chain
  const honest = await signedBody(pkg);
  const res = await axios.post(`${API}/api/notarization/initiate`, honest);
  const req = res.data;
  ROOM = req.videoRoomId;
  check('valid request accepted (201) and recorded on-chain', res.status === 201 && !!req.onChainId, `onChainId=${req.onChainId}`);
  check('commitment stored from public signal', req.citizenIdCommitmentHash === pkg.publicSignals[4]);
  check('server chooses the room code and returns the citizen token', /^[0-9a-f]{16}$/.test(ROOM) && !!req.citizenToken);
  check('proof bytes and raw signals are not returned', req.zkpProofJson === undefined && req.publicSignals === undefined);
  check('replaying the same signed request is rejected (400)', (await post(honest)).status === 400);
  const dupDoc = await post(await signedBody(pkg));
  check('the same document cannot be notarized twice while active (409)', dupDoc.status === 409, JSON.stringify(dupDoc.data?.message || ''));
  const dupUpper = await post(await signedBody(pkg, { docHash: '0x' + DOC_A.slice(2).toUpperCase() }));
  check('an upper-case spelling of the same hash is the same document (409)', dupUpper.status === 409);

  // 4b. access control on reads: a citizen sees only their own request
  const cAuth = { headers: { Authorization: `Bearer ${req.citizenToken}` } };
  check('reading a request without a token is refused (401)', (await status(axios.get(`${API}/api/notarization/${req.id}`))).status === 401);
  check('reading by room code without a token is refused (401)', (await status(axios.get(`${API}/api/notarization/room/${ROOM}`))).status === 401);
  const mine = await axios.get(`${API}/api/notarization/room/${ROOM}`, cAuth);
  check('citizen can read their own request (no proof data)', mine.data.id === req.id && mine.data.zkpProofJson === undefined);
  check('citizen cannot use the notary-only list (401)', (await status(axios.get(`${API}/api/notarization/list`, cAuth))).status === 401);
  const reqB = (await axios.post(`${API}/api/notarization/initiate`, await signedBody(pkg, { docHash: DOC_B }))).data;
  check('a second request gets its own room and token', reqB.videoRoomId !== ROOM && reqB.citizenToken !== req.citizenToken);
  check("one citizen's token cannot read another request (403)", (await status(axios.get(`${API}/api/notarization/${reqB.id}`, cAuth))).status === 403);

  // 5. the notary must really hold a session before anything can be sealed
  const nl = (await axios.post(`${API}/api/auth/notary/login`, { username: 'notary1', password: process.env.NOTARY_DEMO_PASSWORD || 'notary123' })).data;
  const auth = { headers: { Authorization: `Bearer ${nl.accessToken}` } };
  const seal = () => status(axios.post(`${API}/api/notarization/${req.id}/video-session`, { videoSessionHash: '0x' + '11'.repeat(32), roomId: ROOM }, auth));

  const early = await seal();
  check('cannot seal a video session that never happened (400)', early.status === 400, JSON.stringify(early.data?.message || ''));
  check('sign is refused before the video step (400)', (await status(axios.post(`${API}/api/notarization/${req.id}/sign`, {}, auth))).status === 400);

  const fakeNotary = await join('notary', ROOM, { token: 'not-a-real-token' });
  check('joining as notary without a valid token is refused', !fakeNotary.ok, fakeNotary.reason); fakeNotary.socket.close();
  const noRoom = await join('citizen', 'room-with-no-request', { token: req.citizenToken });
  check('joining a room that has no request is refused', !noRoom.ok, noRoom.reason); noRoom.socket.close();
  const noToken = await join('citizen', ROOM);
  check('joining as citizen without a token is refused', !noToken.ok, noToken.reason); noToken.socket.close();
  const wrongCitizen = await join('citizen', ROOM, { token: reqB.citizenToken });
  check("another request's citizen token cannot join this room", !wrongCitizen.ok, wrongCitizen.reason); wrongCitizen.socket.close();

  const n = await join('notary', ROOM, { token: nl.accessToken });
  const c = await join('citizen', ROOM, { token: req.citizenToken });
  check('notary (with token) and citizen join the room', n.ok && c.ok);
  const dupe = await join('notary', ROOM, { token: nl.accessToken });
  check('a second notary connection in the same room is refused', !dupe.ok, dupe.reason); dupe.socket.close();

  const gap = await upload(c.socket, 3);
  check('out-of-order recording chunk rejected', gap.ok === false, gap.error);
  for (let i = 0; i < 2; i++) { await upload(c.socket, i); await upload(n.socket, i); }
  const stillShort = await seal();
  check('sealing before the minimum duration is refused (400)', stillShort.status === 400, JSON.stringify(stillShort.data?.message || ''));
  console.log(`      …both parties stay connected for ${MIN_SESSION + 1}s`);
  await sleep((MIN_SESSION + 1) * 1000);
  await upload(c.socket, 2); await upload(n.socket, 2);

  // client-supplied hash / roomId in the body must be ignored
  const sealed = await axios.post(`${API}/api/notarization/${req.id}/video-session`, { videoSessionHash: '0x' + '11'.repeat(32), roomId: 'other' }, auth);
  check('video session sealed from the server ledger', sealed.data.state === 'VIDEO_VERIFIED');
  check('client-supplied video hash ignored', sealed.data.videoSessionHash !== '0x' + '11'.repeat(32) && /^0x[0-9a-f]{64}$/.test(sealed.data.videoSessionHash));
  n.socket.close(); c.socket.close();

  const fakeSig = '0x' + '11'.repeat(64);
  const signed = await axios.post(`${API}/api/notarization/${req.id}/sign`, { signature: fakeSig, caProvider: 'MISA-CA' }, auth);
  check('signed with the notary own CA certificate; client signature/CA ignored', signed.data.state === 'SIGNED_CA' && signed.data.caSignature !== fakeSig.slice(2) && /^[0-9a-f]{128}$/.test(signed.data.caSignature));
  const env = JSON.parse(signed.data.caEnvelope);
  check('signed payload binds document and video session', env.payload.docHash === req.docHash && env.payload.videoSessionHash === sealed.data.videoSessionHash && env.payload.caProvider === 'VNPT-CA');

  // 5b. the document: it must be uploaded (encrypted at rest) before the notarization can be minted
  const noDoc = await status(axios.post(`${API}/api/notarization/${req.id}/mint`, {}, auth));
  check('cannot mint before the document is uploaded (400)', noDoc.status === 400 && /document/i.test(JSON.stringify(noDoc.data?.message)), JSON.stringify(noDoc.data?.message || ''));
  const form = (bytes: Buffer) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(bytes)]), 'doc.pdf'); return f; };
  const put = (id: string, bytes: Buffer, token?: string) =>
    status(axios.post(`${API}/api/notarization/${id}/document`, form(bytes), { headers: token ? { Authorization: `Bearer ${token}` } : {} }));
  check('uploading a document without a token is refused (401)', (await put(req.id, DOC_BYTES)).status === 401);
  check("another request's citizen cannot upload to this request (403)", (await put(req.id, DOC_BYTES, reqB.citizenToken)).status === 403);
  const wrongFile = await put(req.id, Buffer.from('a different file'), req.citizenToken);
  check('a file that is not the committed document is rejected (400)', wrongFile.status === 400, JSON.stringify(wrongFile.data?.message || ''));
  const up = await axios.post(`${API}/api/notarization/${req.id}/document`, form(DOC_BYTES), cAuth);
  check('citizen uploads the real document (stored under a CID)', up.status === 201 && /^b[a-z2-7]{20,}$/.test(up.data.ipfsCid) && up.data.docSize === DOC_BYTES.length, up.data.ipfsCid);
  check('the document cannot be replaced once stored (409)', (await put(req.id, DOC_BYTES, req.citizenToken)).status === 409);
  const dl = await axios.get(`${API}/api/notarization/${req.id}/document`, { ...auth, responseType: 'arraybuffer' });
  check('notary downloads exactly the original bytes', Buffer.from(dl.data).equals(DOC_BYTES));
  check('download is served as an attachment, never rendered', dl.headers['content-disposition']?.startsWith('attachment') && dl.headers['x-content-type-options'] === 'nosniff');
  check("another request's citizen cannot download it (403)", (await status(axios.get(`${API}/api/notarization/${req.id}/document`, { headers: { Authorization: `Bearer ${reqB.citizenToken}` } }))).status === 403);
  check('downloading without a token is refused (401)', (await status(axios.get(`${API}/api/notarization/${req.id}/document`))).status === 401);

  // what is on disk is ciphertext, and its CID is the hash of those bytes
  const STORAGE = process.env.STORAGE_DIR, RECS = process.env.RECORDINGS_DIR;
  if (STORAGE) {
    const stored = fs.readFileSync(path.join(STORAGE, 'objects', up.data.ipfsCid));
    check('stored document is encrypted (plaintext not found on disk)', !stored.includes(Buffer.from(MARKER)) && stored.length > DOC_BYTES.length);
  } else console.log('SKIP  on-disk checks (set STORAGE_DIR / RECORDINGS_DIR to the backend directories)');
  if (RECS) {
    const files = fs.readdirSync(path.join(RECS, ROOM));
    check('recording chunks are stored encrypted (.enc only)', files.length >= 6 && files.every((f) => f.endsWith('.webm.enc')), `${files.length} files`);
  }

  const minted = (await axios.post(`${API}/api/notarization/${req.id}/mint`, { ipfsCid: 'QmAttackerChosenCid' }, auth)).data;
  check('the on-chain CID is the stored document CID, not a caller-supplied one', minted.ipfsCid === up.data.ipfsCid);
  check('notarization minted', minted.state === 'NOTARIZED_MINTED' && !!minted.sbtTokenId, `tokenId=${minted.sbtTokenId}`);

  // 6. SBT belongs to the proven citizen wallet, not the server's relayer wallet
  const dep = JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_FILE || path.join(__dirname, '../../smart-contracts/deployments/localhost.json'), 'utf8'));
  const sbt = new ethers.Contract(dep.contracts.NotarizationSBT, ['function ownerOf(uint256) view returns (address)', 'function locked(uint256) view returns (bool)'], provider);
  check('SBT owner is the citizen wallet', (await sbt.ownerOf(minted.sbtTokenId)) === citizenAddr);
  check('SBT is soulbound (locked)', await sbt.locked(minted.sbtTokenId));
  const v = (await axios.get(`${API}/api/notarization/verify/${minted.sbtTokenId}`)).data;
  check('public verification works', v.valid === true && v.source === 'blockchain');
  check('server re-validates the CA signature (chain, revocation, content) and it matches the chain', v.caValidation?.valid === true && v.caValidation?.matchesOnChain === true, v.caValidation?.errors?.join(';'));
  check('verification exposes the sealed video session', v.videoSession?.overlapSeconds >= MIN_SESSION && v.videoSession?.recordedChunks?.citizen === 3 && v.videoSession?.recordedChunks?.notary === 3);

  // 6b. database and chain agree (and the report is notary-only)
  check('reconcile is refused without a notary token (401)', (await status(axios.post(`${API}/api/notarization/reconcile`, {}, cAuth))).status === 401);
  const rec = (await axios.post(`${API}/api/notarization/reconcile`, {}, auth)).data;
  // The chain may be shared with earlier runs: only this run's own documents must be accounted for
  const mine2 = rec.orphans.filter((o: any) => [DOC_A, DOC_B].includes(o.docHash));
  check('database and chain are consistent (no issues, none of this run is orphaned)', rec.checked >= 2 && rec.issues.length === 0 && mine2.length === 0, JSON.stringify({ checked: rec.checked, issues: rec.issues, orphans: mine2 }));
  console.log(`      (${rec.orphans.length} request(s) on the chain belong to other databases: reported as orphans, as designed)`);

  // 7. rate limiting on the public entry point (limit: 30 requests / minute / IP; this must stay last)
  let limited = false;
  for (let i = 0; i < 60 && !limited; i++) limited = (await post({}, { 'x-enforce-throttle': '1' })).status === 429;
  check('flooding the initiate endpoint gets rate limited (429)', limited);

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll end-to-end checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e.response?.data || e); process.exit(1); });
