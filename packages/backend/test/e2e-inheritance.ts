/*
 * End-to-end check of an inheritance division against running services (hardhat node, mock issuer, backend): the
 * 15-day public notice enforced by the contract (the chain clock is advanced with evm_increaseTime), the (simulated)
 * commune confirmation, complaints that hold or end the case, and every recorded heir having to take part.
 * Run by `npm run test:e2e` after e2e-will.ts; needs ASSET_REGISTRY_PATH.
 */
import axios from 'axios';
import { ethers } from 'ethers';
import { createHash, randomBytes } from 'crypto';
import { io, Socket } from 'socket.io-client';
import * as fs from 'fs';
import * as path from 'path';
import { PDFDocument } from 'pdf-lib';
import { ZKProver } from '../../zkp-circuits/src/prover';

const ISSUER = process.env.ISSUER_URL || 'http://localhost:3001';
const API = process.env.API_URL || 'http://localhost:3000';
const RPC = process.env.RPC_URL || 'http://127.0.0.1:8545';
const REGISTRY = process.env.ASSET_REGISTRY_PATH;
const MIN_SESSION = Number(process.env.MIN_VIDEO_SESSION_SECONDS || 10);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MNEMONIC = 'test test test test test test test test test test test junk';
const walletAt = (i: number) => ethers.HDNodeWallet.fromPhrase(MNEMONIC, undefined, `m/44'/60'/0'/0/${i}`);

let failures = 0;
const check = (name: string, ok: boolean, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`);
  if (!ok) failures++;
};
const status = async (p: Promise<any>) => {
  try { const r = await p; return { status: r.status, data: r.data }; }
  catch (e: any) { return { status: e.response?.status ?? 0, data: e.response?.data }; }
};
const msg = (r: { data: any }) => JSON.stringify(r.data?.message ?? '');

function joinRoom(role: 'citizen' | 'notary', roomId: string, token: string): Promise<{ socket: Socket; ok: boolean; reason?: string }> {
  return new Promise((resolve) => {
    const socket = io(`${API}/signaling`, { transports: ['websocket'] });
    const done = (ok: boolean, reason?: string) => resolve({ socket, ok, reason });
    socket.on('room-state', () => done(true));
    socket.on('join-error', (e: any) => done(false, e.reason));
    socket.on('connect', () => socket.emit('join-room', { roomId, role, token }));
    setTimeout(() => done(false, 'timeout'), 8000);
  });
}
const upload = (socket: Socket, index: number) =>
  new Promise<any>((resolve) => socket.emit('stream-chunk', { chunkIndex: index, chunk: randomBytes(4096) }, resolve));

async function main() {
  if (!REGISTRY) throw new Error('ASSET_REGISTRY_PATH is not set: run this through `npm run test:e2e`');
  const year = new Date().getUTCFullYear();
  const prover = new ZKProver();
  await prover.init();

  const people = {
    alice: { citizenId: '001085012345', wallet: walletAt(3), secret: '111111111111111111111111111111' },
    bob: { citizenId: '079090023456', wallet: walletAt(5), secret: '222222222222222222222222222222' },
    carol: { citizenId: '031080034567', wallet: walletAt(6), secret: '333333333333333333333333333333' },
  } as Record<string, any>;
  for (const p of Object.values(people)) {
    const login = (await axios.post(`${ISSUER}/api/bneid/auth/login`, { citizenId: p.citizenId, otp: '123456' })).data;
    const issued = (await axios.post(`${ISSUER}/api/bneid/credentials/issue`, {}, { headers: { Authorization: `Bearer ${login.accessToken}` } })).data;
    p.vc = issued.credential;
    p.did = issued.credential.credentialSubject.id;
    p.address = p.wallet.address;
    p.proof = await prover.generateProof({ attestation: issued.zkAttestation, secret: p.secret, currentYear: year, holderAddress: p.address });
  }
  const { alice, bob, carol } = people;

  // the simulated registry: for an ESTATE the "owners" are the recorded heirs
  const rec = (key: string, status: string, heirs: string[], note?: string) => ({ key: `ESTATE:${key}`, description: key, status, ownerDids: heirs, note });
  fs.writeFileSync(REGISTRY, JSON.stringify([
    rec('E2EH100', 'CLEAR', [alice.did, bob.did]),
    rec('E2EH200', 'CLEAR', [alice.did, bob.did, carol.did]), // carol is an heir too
    rec('E2EH300', 'RESTRAINED', [alice.did, bob.did], 'a court case about the estate'),
    rec('E2EH400', 'CLEAR', [alice.did, bob.did]),
  ]));

  const pdf = async (tag: string) => {
    const d = await PDFDocument.create();
    d.addPage().drawText(`${tag} 1`);
    d.addPage().drawText(`${tag} 2`);
    return Buffer.from(await d.save());
  };
  const hashOf = (b: Buffer) => '0x' + createHash('sha256').update(b).digest('hex');
  const DEED = await pdf('division of the estate');
  const m = (r: any) => msg(r);

  const evidence = async (p: any, docHash: string) => {
    const ch = (await axios.post(`${API}/api/auth/citizen/challenge`, { citizenAddress: p.address, citizenDid: p.did, docHash, documentType: 'INHERITANCE_DIVISION' })).data;
    const { domain, types, message } = ch.typedData;
    return { citizenDid: p.did, vc: p.vc, zkpProof: { proof: p.proof.proof, publicSignals: p.proof.publicSignals }, nonce: ch.nonce, walletSignature: await p.wallet.signTypedData(domain, types, message) };
  };
  const heirs = [{ role: 'HEIR', address: alice.address }, { role: 'HEIR', address: bob.address }];
  const open = async (o: any = {}) => {
    const docHash = o.docHash ?? hashOf(DEED);
    return status(axios.post(`${API}/api/cases`, { profileId: 'INHERITANCE_DIVISION', docHash, docName: 'division.pdf', assetRef: 'E2EH100', parties: heirs, ...(await evidence(alice, docHash)), ...o }));
  };

  const profiles = (await axios.get(`${API}/api/cases/profiles`)).data;
  const inh = profiles.find((p: any) => p.id === 'INHERITANCE_DIVISION');
  check('the profile is public: heirs 2-8, a 15-day notice, a death certificate', !!inh && inh.noticePeriodDays === 15 && inh.roles[0].min === 2 && inh.assetRef.kind === 'ESTATE');

  // ---- 1. the registry decides first ----------------------------------------------------------------------------
  const lone = await open({ parties: [{ role: 'HEIR', address: alice.address }] });
  check('a single heir cannot divide an estate (400)', lone.status === 400, m(lone));
  const unknown = await open({ assetRef: 'E2EH999' });
  check('an unknown death certificate is refused (400)', unknown.status === 400 && /death certificate is not in/.test(m(unknown)), m(unknown));
  const disputed = await open({ assetRef: 'E2EH300' });
  check('an estate under a court case is refused (400)', disputed.status === 400 && /restrained/.test(m(disputed)), m(disputed));

  // ---- 2. the main case; side cases are opened before the chain clock is moved --------------------------------------
  const opened = await open();
  check('the heirs open the division (201)', opened.status === 201 && opened.data.noticeEndsAt, m(opened));
  const c = opened.data;
  const days = (new Date(c.noticeEndsAt).getTime() - Date.now()) / 86_400_000;
  check('the notice runs fifteen days, as fixed by the contract', days > 14.9 && days < 15.1, days.toFixed(3));
  const dep = JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_FILE || path.join(__dirname, '../../smart-contracts/deployments/localhost.json'), 'utf8'));
  const provider = new ethers.JsonRpcProvider(RPC);
  const wf = new ethers.Contract(dep.contracts.NotarizationWorkflow, [
    'function caseInfo(uint256) view returns (bytes32 profileId, bytes32 profileHash, uint64 expiresAt, uint8 channel, uint64 noticeEnd, uint8 partyCount, uint8 joinedCount, uint8 signedCount, bool partySignaturesRequired, bytes32 partiesRoot)',
  ], provider);
  const info = await wf.caseInfo(c.onChainId);
  check('on-chain: the end of the notice is recorded', Math.abs(Number(info.noticeEnd) * 1000 - new Date(c.noticeEndsAt).getTime()) < 1000);
  const aliceAuth = { headers: { Authorization: `Bearer ${c.citizenToken}` } };

  const pub = (await axios.get(`${API}/api/cases/${c.id}/notice`)).data;
  check('the public notice shows what it is about and when it ends, and no one by name', pub.subject.ref === 'E2EH100' && pub.partyCount === 2 && pub.confirmedAt === null && !JSON.stringify(pub).includes(alice.did) && !JSON.stringify(pub).toLowerCase().includes(alice.address.toLowerCase()));

  const joined = await status(axios.post(`${API}/api/cases/${c.id}/join`, { citizenAddress: bob.address, ...(await evidence(bob, hashOf(DEED))) }));
  check('the second heir joins (201)', joined.status === 201, m(joined));
  const bobAuth = { headers: { Authorization: `Bearer ${joined.data.citizenToken}` } };

  const nl = (await axios.post(`${API}/api/auth/notary/login`, { username: 'notary1', password: process.env.NOTARY_DEMO_PASSWORD || 'notary123' })).data;
  const nAuth = { headers: { Authorization: `Bearer ${nl.accessToken}` } };
  const roomA = c.parties[0].videoRoomId, roomB = c.parties[1].videoRoomId;
  const socks = [await joinRoom('notary', roomA, nl.accessToken), await joinRoom('citizen', roomA, c.citizenToken), await joinRoom('notary', roomB, nl.accessToken), await joinRoom('citizen', roomB, joined.data.citizenToken)];
  check('the notary meets each heir', socks.every((s) => s.ok));
  for (let i = 0; i < 2; i++) for (const s of socks) await upload(s.socket, i);
  console.log(`      …both sessions stay connected for ${MIN_SESSION + 1}s`);
  await sleep((MIN_SESSION + 1) * 1000);
  for (const s of socks) await upload(s.socket, 2);
  const sealedVideo = await status(axios.post(`${API}/api/cases/${c.id}/video-session`, {}, nAuth));
  check('both sessions are sealed', sealedVideo.status === 200 && sealedVideo.data.state === 'VIDEO_VERIFIED', m(sealedVideo));
  socks.forEach((s) => s.socket.close());

  const form = (b: Buffer) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(b)]), 'division.pdf'); return f; };
  await axios.post(`${API}/api/cases/${c.id}/document`, form(DEED), aliceAuth);
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('signer')]);
  const photo = (auth: any) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(PNG)]), 's.png'); return axios.post(`${API}/api/cases/${c.id}/evidence`, f, auth); };
  await photo(aliceAuth); await photo(bobAuth);

  // ---- 3. side cases (before the clock moves) ---------------------------------------------------------------------------
  const leftOut = await open({ assetRef: 'E2EH200', docHash: hashOf(await pdf('left out')) });
  const jl = await status(axios.post(`${API}/api/cases/${leftOut.data.id}/join`, { citizenAddress: bob.address, ...(await evidence(bob, leftOut.data.docHash)) }));
  const asked = await axios.post(`${API}/api/cases/${leftOut.data.id}/checks`, {}, nAuth);
  check('an heir recorded in the registry but absent from the parties blocks the case', jl.status === 201 && asked.data.ok === false && /every heir must take part/.test(asked.data.problem), asked.data.problem);

  const second = await open({ assetRef: 'E2EH400', docHash: hashOf(await pdf('complaint')) });
  const c2 = (await axios.post(`${API}/api/cases/${second.data.id}/notice/complaints`, { text: 'The deceased had another child who was never told.', contact: 'someone@example.org' })).data;
  check('anyone may file a complaint on the public notice (201), no account needed', !!c2.id && c2.onHold === true);
  const upheld = await axios.post(`${API}/api/cases/${second.data.id}/notice/complaints/${c2.id}/resolve`, { outcome: 'UPHELD', note: 'Another child exists and must be heard.' }, nAuth);
  check('the notary upholds it: the case is refused, with the reason', upheld.data.rejected === true && /complaint against the notice was upheld/.test(upheld.data.rejectReason));
  const lateComplaint = await status(axios.post(`${API}/api/cases/${second.data.id}/notice/complaints`, { text: 'one more complaint here' }));
  check('a refused case takes no more complaints (409)', lateComplaint.status === 409, m(lateComplaint));

  // ---- 4. the main case: notice gates ------------------------------------------------------------------------------------------
  const signing = (auth: any) => axios.get(`${API}/api/cases/${c.id}/signing`, auth).then((r) => r.data);
  const sig = async (p: any, auth: any) => { const t = (await signing(auth)).typedData; return p.wallet.signTypedData(t.domain, t.types, t.message); };
  const pageSig = async (p: any, auth: any) => { const t = (await signing(auth)).pagesTypedData; return p.wallet.signTypedData(t.domain, t.types, t.message); };
  const submit = async (p: any, auth: any) => status(axios.post(`${API}/api/cases/${c.id}/signatures`, { signature: await sig(p, auth), pagesSignature: await pageSig(p, auth) }, auth));

  const s1 = await submit(alice, aliceAuth);
  check('nobody signs before the commune has confirmed the notice (409)', s1.status === 409 && /not been confirmed by the commune/.test(m(s1)), m(s1));
  const wrongKey = await status(axios.post(`${API}/api/cases/${c.id}/notice/confirm`, { location: 'Commune board' }, { headers: { 'x-commune-key': 'nope' } }));
  check('a wrong commune key is refused (403)', wrongKey.status === 403, m(wrongKey));
  const noKey = await status(axios.post(`${API}/api/cases/${c.id}/notice/confirm`, { location: 'Commune board' }, nAuth));
  check('a notary token is not the commune either (403)', noKey.status === 403, m(noKey));
  const confirmed = await status(axios.post(`${API}/api/cases/${c.id}/notice/confirm`, { location: 'Commune board, ward 3' }, { headers: { 'x-commune-key': process.env.COMMUNE_KEY || 'commune-demo' } }));
  check('the (simulated) commune confirms the notice was posted (200)', confirmed.status === 200 && confirmed.data.location === 'Commune board, ward 3', m(confirmed));
  const s2 = await submit(alice, aliceAuth);
  check('before the fifteen days are over nobody signs (409)', s2.status === 409 && /notice period runs until/.test(m(s2)), m(s2));

  const filed = (await axios.post(`${API}/api/cases/${c.id}/notice/complaints`, { text: 'I am also an heir and nobody told me about this division.' })).data;
  const held = await submit(alice, aliceAuth);
  check('a complaint puts the case on hold (409)', held.status === 409 && /on hold/.test(m(held)), m(held));
  check('the public notice says so', (await axios.get(`${API}/api/cases/${c.id}/notice`)).data.onHold === true);
  const asParty = await status(axios.post(`${API}/api/cases/${c.id}/notice/complaints/${filed.id}/resolve`, { outcome: 'DISMISSED', note: 'trying to dismiss it myself' }, aliceAuth));
  check('a party cannot decide the complaint (401/403)', asParty.status === 401 || asParty.status === 403, String(asParty.status));
  const seen = (await axios.get(`${API}/api/cases/${c.id}`, aliceAuth)).data.notice.complaints[0];
  check('a party sees that a complaint exists but not what it says', !!seen && seen.text === undefined);
  await axios.post(`${API}/api/cases/${c.id}/notice/complaints/${filed.id}/resolve`, { outcome: 'DISMISSED', note: 'The person is not an heir: no kinship in the registry.' }, nAuth);
  const stillWaiting = await submit(alice, aliceAuth);
  check('once decided the hold is lifted, but the period must still run (409)', stillWaiting.status === 409 && /notice period runs until/.test(m(stillWaiting)), m(stillWaiting));

  // ---- 5. the fifteen days pass (the chain clock moves; the contract and the backend both read it) --------------------------
  // The chain clock drifts from the wall clock as blocks are mined: set the next block just after the end of the notice
  await provider.send('evm_setNextBlockTimestamp', [Math.floor(new Date(c.noticeEndsAt).getTime() / 1000) + 10]);
  await provider.send('evm_mine', []);
  const a1 = await submit(alice, aliceAuth);
  check('after the period the first heir signs (201)', a1.status === 201, m(a1));
  const premature = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('the notary cannot seal with one heir missing (400)', premature.status === 400 && /Not all parties have signed/.test(m(premature)), m(premature));
  const a2 = await submit(bob, bobAuth);
  check('the second heir signs (201)', a2.status === 201 && a2.data.signedCount === 2, m(a2));
  const sealed = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('the notary seals (200)', sealed.status === 200 && sealed.data.state === 'SIGNED_CA', m(sealed));
  const minted = (await axios.post(`${API}/api/cases/${c.id}/mint`, {}, nAuth)).data;
  check('the certificate is minted', minted.state === 'NOTARIZED_MINTED' && !!minted.certificateNumber, minted.certificateNumber);
  const v = (await axios.get(`${API}/api/notarization/verify/${minted.certificateNumber}`)).data;
  check('verification: valid, both heirs acknowledged every page', v.valid === true && v.case.pageCount === 2 && v.case.pagesAcknowledged === 2);

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll inheritance checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e.response?.data || e); process.exit(1); });
