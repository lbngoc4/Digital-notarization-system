/*
 * End-to-end check of a will against running services (hardhat node, mock issuer, backend): the channel rule enforced
 * on-chain, an optional witness, the urgent period, the notary's statements (capacity, free will) before sealing,
 * a token and a public verification that show nothing about the will, and a refusal for coercion.
 * Run by `npm run test:e2e` after e2e-sale.ts.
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
  const year = new Date().getUTCFullYear();
  const prover = new ZKProver();
  await prover.init();

  const people = {
    alice: { citizenId: '001085012345', wallet: walletAt(3), secret: '111111111111111111111111111111' }, // testator
    bob: { citizenId: '079090023456', wallet: walletAt(5), secret: '222222222222222222222222222222' }, // witness
  } as Record<string, any>;
  for (const p of Object.values(people)) {
    const login = (await axios.post(`${ISSUER}/api/bneid/auth/login`, { citizenId: p.citizenId, otp: '123456' })).data;
    const issued = (await axios.post(`${ISSUER}/api/bneid/credentials/issue`, {}, { headers: { Authorization: `Bearer ${login.accessToken}` } })).data;
    p.vc = issued.credential;
    p.did = issued.credential.credentialSubject.id;
    p.address = p.wallet.address;
    p.proof = await prover.generateProof({ attestation: issued.zkAttestation, secret: p.secret, currentYear: year, holderAddress: p.address });
  }
  const { alice, bob } = people;

  const pdf = async (tag: string) => {
    const d = await PDFDocument.create();
    d.addPage().drawText(tag);
    return Buffer.from(await d.save());
  };
  const hashOf = (b: Buffer) => '0x' + createHash('sha256').update(b).digest('hex');
  const WILL = await pdf('will of the testator');
  const DOC = hashOf(WILL);
  const m = (r: any) => msg(r);

  const evidence = async (p: any, docHash: string) => {
    const ch = (await axios.post(`${API}/api/auth/citizen/challenge`, { citizenAddress: p.address, citizenDid: p.did, docHash, documentType: 'WILL' })).data;
    const { domain, types, message } = ch.typedData;
    return { citizenDid: p.did, vc: p.vc, zkpProof: { proof: p.proof.proof, publicSignals: p.proof.publicSignals }, nonce: ch.nonce, walletSignature: await p.wallet.signTypedData(domain, types, message) };
  };
  const withWitness = [{ role: 'TESTATOR', address: alice.address }, { role: 'WITNESS', address: bob.address }];
  const open = async (o: any = {}) => {
    const docHash = o.docHash ?? DOC;
    return status(axios.post(`${API}/api/cases`, { profileId: 'WILL', docHash, docName: 'will.pdf', parties: withWitness, needsWitness: true, ...(await evidence(alice, docHash)), ...o }));
  };

  const profiles = (await axios.get(`${API}/api/cases/profiles`)).data;
  const will = profiles.find((p: any) => p.id === 'WILL');
  check('the will profile is public: no remote channel, sealed record, two statements, witness optional', !!will && !will.channels.includes('E_REMOTE') && will.sealedRecord === true && will.requiredAttestations.join() === 'CAPACITY,FREE_WILL' && will.roles.find((r: any) => r.name === 'WITNESS').min === 0);

  // ---- 1. the channel: refused by the backend, and by the contract itself -----------------------------------------
  const remote = await open({ channel: 'E_REMOTE' });
  check('a will over the remote channel is refused by the backend (400)', remote.status === 400 && /E_REMOTE/.test(m(remote)), m(remote));

  const dep = JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_FILE || path.join(__dirname, '../../smart-contracts/deployments/localhost.json'), 'utf8'));
  const provider = new ethers.JsonRpcProvider(RPC);
  const wf = new ethers.Contract(dep.contracts.NotarizationWorkflow, [
    'error ChannelNotAllowed()',
    'function initiateCase(bytes32 profileId, bytes32 docHash, bytes32 assetKey, uint8 channel, uint64 expiresAt, tuple(address wallet, bytes32 role)[] invitees, string openerDid, tuple(uint[2] pA, uint[2][2] pB, uint[2] pC, uint[7] pubSignals) proof) returns (uint256)',
    'function caseInfo(uint256) view returns (bytes32 profileId, bytes32 profileHash, uint64 expiresAt, uint8 channel, uint64 noticeEnd, uint8 partyCount, uint8 joinedCount, uint8 signedCount, bool partySignaturesRequired, bytes32 partiesRoot)',
  ], provider);
  const emptyProof = { pA: [0, 0], pB: [[0, 0], [0, 0]], pC: [0, 0], pubSignals: [0, 0, 0, 0, 0, 0, 0] };
  let reverted = '';
  try {
    // Straight to the contract, around the backend: the channel is checked before anything else
    await wf.initiateCase.staticCall(ethers.id('WILL@1'), DOC, ethers.ZeroHash, 2, 0, [{ wallet: alice.address, role: ethers.id('TESTATOR') }], alice.did, emptyProof);
  } catch (e: any) { reverted = e.revert?.name || e.shortMessage || String(e); }
  check('the contract itself refuses a will over the remote channel (ChannelNotAllowed)', reverted === 'ChannelNotAllowed', reverted);

  const noWitness = await open({ parties: [{ role: 'TESTATOR', address: alice.address }] });
  check('a witness is required when asked for and none is listed (400)', noWitness.status === 400 && /witness is required/.test(m(noWitness)), m(noWitness));
  const badUrgent = await open({ urgent: true, expiresAt: new Date(Date.now() + 1e10).toISOString() });
  check('an urgent will has a fixed validity: no end date can be given (400)', badUrgent.status === 400, m(badUrgent));

  // ---- 2. a real will: testator and witness, urgent ------------------------------------------------------------------
  const opened = await open({ urgent: true, channel: 'IN_PERSON' });
  check('the testator opens an urgent will in person (201)', opened.status === 201 && opened.data.channel === 'IN_PERSON' && opened.data.urgent === true, m(opened));
  const c = opened.data;
  const days = (new Date(c.expiresAt).getTime() - Date.now()) / 86_400_000;
  check('its validity is ninety days', days > 89.9 && days < 90.1, days.toFixed(2));
  const info = await wf.caseInfo(c.onChainId);
  check('on-chain: the channel (in person = 0) and the expiry are recorded', Number(info.channel) === 0 && Number(info.expiresAt) > 0);
  const aliceAuth = { headers: { Authorization: `Bearer ${c.citizenToken}` } };

  const joined = await status(axios.post(`${API}/api/cases/${c.id}/join`, { citizenAddress: bob.address, ...(await evidence(bob, DOC)) }));
  check('the witness joins (201)', joined.status === 201, m(joined));
  const bobAuth = { headers: { Authorization: `Bearer ${joined.data.citizenToken}` } };

  const nl = (await axios.post(`${API}/api/auth/notary/login`, { username: 'notary1', password: process.env.NOTARY_DEMO_PASSWORD || 'notary123' })).data;
  const nAuth = { headers: { Authorization: `Bearer ${nl.accessToken}` } };
  const roomA = c.parties[0].videoRoomId, roomB = c.parties[1].videoRoomId;
  const socks = [await joinRoom('notary', roomA, nl.accessToken), await joinRoom('citizen', roomA, c.citizenToken), await joinRoom('notary', roomB, nl.accessToken), await joinRoom('citizen', roomB, joined.data.citizenToken)];
  check('the notary meets the testator and the witness', socks.every((s) => s.ok));
  for (let i = 0; i < 2; i++) for (const s of socks) await upload(s.socket, i);
  console.log(`      …both sessions stay connected for ${MIN_SESSION + 1}s`);
  await sleep((MIN_SESSION + 1) * 1000);
  for (const s of socks) await upload(s.socket, 2);
  const sealedVideo = await status(axios.post(`${API}/api/cases/${c.id}/video-session`, {}, nAuth));
  check('both sessions are sealed', sealedVideo.status === 200 && sealedVideo.data.state === 'VIDEO_VERIFIED', m(sealedVideo));
  socks.forEach((s) => s.socket.close());

  const form = (b: Buffer) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(b)]), 'will.pdf'); return f; };
  await axios.post(`${API}/api/cases/${c.id}/document`, form(WILL), aliceAuth);
  const signing = (auth: any) => axios.get(`${API}/api/cases/${c.id}/signing`, auth).then((r) => r.data);
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('signer')]);
  const photo = (auth: any) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(PNG)]), 's.png'); return axios.post(`${API}/api/cases/${c.id}/evidence`, f, auth); };
  await photo(aliceAuth); await photo(bobAuth);
  const sig = async (p: any, auth: any) => { const t = (await signing(auth)).typedData; return p.wallet.signTypedData(t.domain, t.types, t.message); };
  const submit = async (p: any, auth: any) => status(axios.post(`${API}/api/cases/${c.id}/signatures`, { signature: await sig(p, auth) }, auth));

  const witnessFirst = await submit(bob, bobAuth);
  check('the witness cannot sign before the testator (400)', witnessFirst.status === 400, m(witnessFirst));
  const testatorSigned = await submit(alice, aliceAuth);
  check('the testator signs (201)', testatorSigned.status === 201, m(testatorSigned));
  const witnessSigned = await submit(bob, bobAuth);
  check('then the witness signs (201)', witnessSigned.status === 201 && witnessSigned.data.signedCount === 2, m(witnessSigned));

  // ---- 3. the notary must state capacity and free will before sealing ---------------------------------------------------
  const early = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('the notary cannot seal before the statements (400)', early.status === 400 && /not yet stated: CAPACITY, FREE_WILL/.test(m(early)), m(early));
  const attest = (id: string, body: any) => status(axios.post(`${API}/api/cases/${id}/attest`, body, nAuth));
  const odd = await attest(c.id, { kind: 'SOMETHING', passed: true });
  check('a statement the profile does not ask for is refused (400)', odd.status === 400, m(odd));
  const asParty = await status(axios.post(`${API}/api/cases/${c.id}/attest`, { kind: 'CAPACITY', passed: true }, aliceAuth));
  check('a party cannot make the notary\'s statement (401/403)', asParty.status === 401 || asParty.status === 403, String(asParty.status));
  check('capacity recorded', (await attest(c.id, { kind: 'CAPACITY', passed: true })).status === 200);
  const half = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('one statement is not enough (400)', half.status === 400 && /FREE_WILL/.test(m(half)), m(half));
  check('free will recorded', (await attest(c.id, { kind: 'FREE_WILL', passed: true })).status === 200);
  const sealed = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('the notary seals (200)', sealed.status === 200 && sealed.data.state === 'SIGNED_CA', m(sealed));
  const minted = (await axios.post(`${API}/api/cases/${c.id}/mint`, {}, nAuth)).data;
  check('the certificate is minted', minted.state === 'NOTARIZED_MINTED' && !!minted.certificateNumber, minted.certificateNumber);

  // ---- 4. nothing public about the will ---------------------------------------------------------------------------------------
  const v = (await axios.get(`${API}/api/notarization/verify/${minted.certificateNumber}`)).data;
  const text = JSON.stringify(v);
  check('verification: valid, sealed, urgent with an expiry', v.valid === true && v.case.sealed === true && v.case.urgent === true && !!v.case.expiresAt);
  check('verification shows no type, no DID, no document location, no parties, no profile name', v.record.documentType === 'SEALED' && v.record.citizenDid === null && v.record.ipfsCid === null && v.case.parties.length === 0 && v.case.profileId === null && !text.includes(alice.did) && !text.includes(bob.did) && !/WILL/.test(text.replace(/FREE_WILL/g, '')), text.match(/.{20}WILL.{20}/)?.[0]);
  const sbt = new ethers.Contract(dep.contracts.NotarizationSBT, ['function tokenURI(uint256) view returns (string)'], provider);
  const uri = Buffer.from((await sbt.tokenURI(v.tokenId)).split(',')[1], 'base64').toString();
  check('the token itself carries no type and no DID', /SEALED/.test(uri) && !/WILL/.test(uri) && !uri.includes(alice.did), uri);

  // ---- 5. coercion: the notary says no ------------------------------------------------------------------------------------------
  const DOC2 = hashOf(await pdf('second will'));
  const second = await open({ docHash: DOC2, parties: [{ role: 'TESTATOR', address: alice.address }], needsWitness: false });
  check('a will without a witness opens when none is required (201)', second.status === 201, m(second));
  const silent = await attest(second.data.id, { kind: 'FREE_WILL', passed: false });
  check('refusing needs a reason (400)', silent.status === 400, m(silent));
  const refused = await attest(second.data.id, { kind: 'FREE_WILL', passed: false, note: 'A relative answered every question for the testator.' });
  check('"not of free will" refuses the case, with the reason kept (200)', refused.status === 200 && refused.data.rejected === true && /FREE_WILL not satisfied/.test(refused.data.rejectReason), m(refused));
  const after = await attest(second.data.id, { kind: 'CAPACITY', passed: true });
  check('a refused case takes no more steps (409)', after.status === 409, m(after));
  const again = await open({ docHash: DOC2, parties: [{ role: 'TESTATOR', address: alice.address }], needsWitness: false });
  check('the document is free again on-chain, and can be brought again (201)', again.status === 201, m(again));

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll will checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e.response?.data || e); process.exit(1); });
