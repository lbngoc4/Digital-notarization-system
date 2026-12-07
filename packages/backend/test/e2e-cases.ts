/*
 * End-to-end check of a multi-party case (power of attorney) against running services (hardhat node, mock issuer,
 * backend), real ZK proofs, real wallets, real video-session ledger. Run by `npm run test:e2e` after e2e-flow.ts, or by hand:
 *   npx ts-node --transpile-only packages/backend/test/e2e-cases.ts
 */
import axios from 'axios';
import { ethers } from 'ethers';
import { createHash, randomBytes } from 'crypto';
import { io, Socket } from 'socket.io-client';
import * as fs from 'fs';
import * as path from 'path';
import { ZKProver } from '../../zkp-circuits/src/prover';
import { partiesRoot } from '../src/modules/cases/case-profile';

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

function join(role: 'citizen' | 'notary', roomId: string, token: string): Promise<{ socket: Socket; ok: boolean; reason?: string }> {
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

  // three citizens, each with their own wallet: alice (principal), bob (agent), carol (not invited)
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
    p.attestation = issued.zkAttestation;
    p.address = p.wallet.address;
    p.proof = await prover.generateProof({ attestation: p.attestation, secret: p.secret, currentYear: year, holderAddress: p.address });
  }
  const { alice, bob, carol } = people;

  const DOC_BYTES = Buffer.concat([Buffer.from('GIAY-UY-QUYEN-NHIEU-BEN'), randomBytes(2000)]);
  const docHashOf = (b: Buffer) => '0x' + createHash('sha256').update(b).digest('hex');
  const DOC = docHashOf(DOC_BYTES);
  const DOC_2 = '0x' + randomBytes(32).toString('hex');
  const parties = [{ role: 'PRINCIPAL', address: alice.address }, { role: 'AGENT', address: bob.address }];

  /** What a person presents: wallet challenge signed, credential, age proof. */
  const evidence = async (p: any, docHash: string, o: { signer?: ethers.Signer; proof?: any } = {}) => {
    const ch = (await axios.post(`${API}/api/auth/citizen/challenge`, { citizenAddress: p.address, citizenDid: p.did, docHash, documentType: 'POA' })).data;
    const { domain, types, message } = ch.typedData;
    const walletSignature = await (o.signer ?? p.wallet).signTypedData(domain, types, message);
    const pr = o.proof ?? p.proof;
    return { citizenDid: p.did, vc: p.vc, zkpProof: { proof: pr.proof, publicSignals: pr.publicSignals }, nonce: ch.nonce, walletSignature };
  };
  const create = async (body: any) => status(axios.post(`${API}/api/cases`, body));
  const createBody = async (o: any = {}) => ({
    profileId: 'POA', docHash: DOC, docName: 'poa.pdf', parties, ...(await evidence(alice, o.docHash ?? DOC)), ...o,
  });

  // ---- 0. the public list of transaction types --------------------------------------------------
  const profiles = (await axios.get(`${API}/api/cases/profiles`)).data;
  const poa = profiles.find((p: any) => p.id === 'POA');
  check('the transaction types are public and POA carries its rules, hash and legal basis', !!poa && poa.roles.length === 2 && /^0x[0-9a-f]{64}$/.test(poa.hash) && poa.legalBasis.length > 0);

  // ---- 1. opening: the profile rules are enforced -----------------------------------------------
  check('an unknown transaction type is refused (404)', (await create(await createBody({ profileId: 'NOPE' }))).status === 404);
  check('a power of attorney without an agent is refused (400)', (await create(await createBody({ parties: [parties[0]] }))).status === 400);
  check('roles out of order are refused (400)', (await create(await createBody({ parties: [parties[1], parties[0]] }))).status === 400);
  check('the same wallet in two seats is refused (400)', (await create(await createBody({ parties: [parties[0], { role: 'AGENT', address: alice.address }] }))).status === 400);
  check('an expiry in the past is refused (400)', (await create(await createBody({ expiresAt: new Date(Date.now() - 86400_000).toISOString() }))).status === 400);
  // alice opens the case, but the wallet that signs is bob's
  const spoof = await create(await createBody({ ...(await evidence(alice, DOC, { signer: bob.wallet })) }));
  check("another wallet signing for the opener is refused (400)", spoof.status === 400, msg(spoof));
  const notBob = await create(await createBody({ ...(await evidence(alice, DOC, { proof: bob.proof })) }));
  check("someone else's age proof for the opener is refused (400)", notBob.status === 400, msg(notBob));

  // ---- 2. a real case --------------------------------------------------------------------------
  const expiresAt = new Date(Date.now() + 30 * 86400_000).toISOString();
  const opened = await create(await createBody({ expiresAt }));
  check('alice opens a power of attorney (201), recorded on-chain with a token for her own room', opened.status === 201 && !!opened.data.onChainId && !!opened.data.citizenToken, msg(opened));
  const c = opened.data;
  const aliceAuth = { headers: { Authorization: `Bearer ${c.citizenToken}` } };
  check('the case runs under the POA rules and anchors their hash', c.profileId === 'POA' && c.profileHash === poa.hash);
  check('only the opener has joined; the agent seat is open', c.parties[0].status === 'JOINED' && c.parties[1].status === 'INVITED');
  check('each party has a separate video room', c.parties[0].videoRoomId !== c.parties[1].videoRoomId && /^[0-9a-f]{16}$/.test(c.parties[0].videoRoomId));
  check('no proof, signals or commitments in the response', JSON.stringify(c).match(/zkpProofJson|publicSignals|commitment/) === null);
  check('the same document cannot be opened twice (409)', (await create(await createBody())).status === 409);

  const inv = (await axios.get(`${API}/api/cases/${c.id}/invitation`)).data;
  check('the public invitation shows seats but no identities', inv.seats.length === 2 && !JSON.stringify(inv).match(/did:|commitment/i));

  // ---- 3. joining ---------------------------------------------------------------------------------
  const joinAs = (p: any, o: any = {}) => status(axios.post(`${API}/api/cases/${c.id}/join`, { citizenAddress: p.address, ...o }));
  const strangerJoin = await joinAs(carol, await evidence(carol, DOC));
  check('a wallet that was not invited cannot join, whatever its proof (403)', strangerJoin.status === 403, msg(strangerJoin));
  const takeSeat = await joinAs(bob, await evidence(bob, DOC, { proof: carol.proof }));
  check("bob cannot take his seat with carol's proof (400)", takeSeat.status === 400, msg(takeSeat));
  check('the opener cannot join twice (409)', (await joinAs(alice, await evidence(alice, DOC))).status === 409);

  const early = await status(axios.post(`${API}/api/cases/${c.id}/video-session`, {}, { headers: { Authorization: `Bearer ${(await axios.post(`${API}/api/auth/notary/login`, { username: 'notary1', password: process.env.NOTARY_DEMO_PASSWORD || 'notary123' })).data.accessToken}` } }));
  check('the notary cannot verify while a party has not joined (400)', early.status === 400 && /not joined/.test(msg(early)), msg(early));

  const joined = await joinAs(bob, await evidence(bob, DOC));
  check('bob joins with his own proof (201) and gets a token for his own room', joined.status === 201 && !!joined.data.citizenToken && joined.data.parties[1].status === 'JOINED', msg(joined));
  const bobAuth = { headers: { Authorization: `Bearer ${joined.data.citizenToken}` } };
  check('a seat is taken once (409)', (await joinAs(bob, await evidence(bob, DOC))).status === 409);

  // ---- 4. reading is for parties and notaries only ------------------------------------------------
  check('reading a case without a token is refused (401)', (await status(axios.get(`${API}/api/cases/${c.id}`))).status === 401);
  const mine = (await axios.get(`${API}/api/cases/${c.id}`, bobAuth)).data;
  check('a party reads the case, parties listed with roles', mine.parties.length === 2 && mine.parties[1].role === 'AGENT');
  check("a party cannot use the notary-only list (401)", (await status(axios.get(`${API}/api/cases/list`, aliceAuth))).status === 401);

  // ---- 5. the notary verifies each party in a separate session ---------------------------------------
  const nl = (await axios.post(`${API}/api/auth/notary/login`, { username: 'notary1', password: process.env.NOTARY_DEMO_PASSWORD || 'notary123' })).data;
  const nAuth = { headers: { Authorization: `Bearer ${nl.accessToken}` } };
  const sealUrl = `${API}/api/cases/${c.id}/video-session`;
  check('sealing a session that never happened is refused (400)', (await status(axios.post(sealUrl, {}, nAuth))).status === 400);

  const roomA = c.parties[0].videoRoomId, roomB = c.parties[1].videoRoomId;
  const wrongRoom = await join('citizen', roomB, c.citizenToken);
  check("alice's token cannot enter bob's room", !wrongRoom.ok, wrongRoom.reason); wrongRoom.socket.close();
  const [nA, cA, nB, cB] = [
    await join('notary', roomA, nl.accessToken), await join('citizen', roomA, c.citizenToken),
    await join('notary', roomB, nl.accessToken), await join('citizen', roomB, joined.data.citizenToken),
  ];
  check('the notary and each party join their own room', nA.ok && cA.ok && nB.ok && cB.ok, [nA, cA, nB, cB].map((x) => x.reason).filter(Boolean).join(','));
  for (let i = 0; i < 2; i++) for (const s of [cA, nA, cB, nB]) await upload(s.socket, i);
  const tooShort = await status(axios.post(sealUrl, {}, nAuth));
  check('sealing before the minimum duration is refused (400)', tooShort.status === 400, msg(tooShort));
  console.log(`      …both sessions stay connected for ${MIN_SESSION + 1}s`);
  await sleep((MIN_SESSION + 1) * 1000);
  for (const s of [cA, nA, cB, nB]) await upload(s.socket, 2);
  const sealed = await axios.post(sealUrl, {}, nAuth);
  check('one session per party sealed; one combined hash recorded', sealed.data.state === 'VIDEO_VERIFIED' && /^0x[0-9a-f]{64}$/.test(sealed.data.videoSessionHash) && sealed.data.parties.every((p: any) => /^0x/.test(p.videoSessionHash)));
  for (const s of [cA, nA, cB, nB]) s.socket.close();
  check('nobody can join after verification (400)', (await joinAs(bob, await evidence(bob, DOC))).status !== 201);

  // ---- 6. the document, then each party signs it ---------------------------------------------------------
  const signing = (auth: any) => axios.get(`${API}/api/cases/${c.id}/signing`, auth).then((r) => r.data);
  check('signing is not open before the document is stored', (await signing(aliceAuth)).open === false);
  const sigFor = async (p: any, auth: any, over?: (m: any) => any) => {
    const { typedData } = await signing(auth);
    return p.wallet.signTypedData(typedData.domain, typedData.types, over ? over(typedData.message) : typedData.message);
  };
  const submit = (auth: any, signature: string) => status(axios.post(`${API}/api/cases/${c.id}/signatures`, { signature }, auth));
  check('a signature before the document is stored is refused (400)', (await submit(aliceAuth, await sigFor(alice, aliceAuth))).status === 400);

  const form = (bytes: Buffer) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(bytes)]), 'poa.pdf'); return f; };
  const put = (auth: any, bytes: Buffer) => status(axios.post(`${API}/api/cases/${c.id}/document`, form(bytes), auth));
  check('a file that is not the committed document is refused (400)', (await put(aliceAuth, Buffer.from('another file'))).status === 400);
  check('the principal uploads the document (201)', (await put(aliceAuth, DOC_BYTES)).status === 201);
  check('the document cannot be replaced (409)', (await put(bobAuth, DOC_BYTES)).status === 409);
  const dl = await axios.get(`${API}/api/cases/${c.id}/document`, { ...bobAuth, responseType: 'arraybuffer' });
  check('the agent reads exactly the original bytes before signing', Buffer.from(dl.data).equals(DOC_BYTES));
  check('reading the document needs a token (401)', (await status(axios.get(`${API}/api/cases/${c.id}/document`))).status === 401);

  const sA = await signing(aliceAuth), sB = await signing(bobAuth);
  check('the principal signs first; it is not yet the agent\'s turn', sA.yourTurn === true && sB.yourTurn === false && sA.open === true);
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('a photo of the signer')]);
  const photoForm = (bytes: Buffer) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(bytes)]), 'me.png'); return f; };
  const sendPhoto = (auth: any, bytes: Buffer) => status(axios.post(`${API}/api/cases/${c.id}/evidence`, photoForm(bytes), auth));
  const noPhoto = await submit(aliceAuth, await sigFor(alice, aliceAuth));
  check('signing without the photo of the signer is refused (400)', noPhoto.status === 400 && /photo/.test(msg(noPhoto)), msg(noPhoto));
  check('a file that is not an image is refused as the photo (400)', (await sendPhoto(aliceAuth, Buffer.from('<script>alert(1)</script>'))).status === 400);
  check('the principal sends her photo (201)', (await sendPhoto(aliceAuth, PNG)).status === 201);
  check('the agent sends his photo (201)', (await sendPhoto(bobAuth, PNG)).status === 201);
  const seenByNotary = await axios.get(`${API}/api/cases/${c.id}/evidence/0`, { ...nAuth, responseType: 'arraybuffer' });
  check('the notary can look at the photo, exactly as sent', Buffer.from(seenByNotary.data).equals(PNG) && /image\/png/.test(seenByNotary.headers['content-type']));
  check("the agent cannot see the principal's photo (403)", (await status(axios.get(`${API}/api/cases/${c.id}/evidence/0`, bobAuth))).status === 403);
  check('the agent cannot sign before the principal (400)', (await submit(bobAuth, await sigFor(bob, bobAuth))).status === 400);
  const notaryEarly = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('the notary cannot seal while parties have not signed (400)', notaryEarly.status === 400 && /Not all parties/.test(msg(notaryEarly)), msg(notaryEarly));

  const evil = await submit(aliceAuth, await sigFor(bob, aliceAuth));
  check("the principal's seat refuses a signature from another wallet (400)", evil.status === 400, msg(evil));
  const other = await submit(aliceAuth, await sigFor(alice, aliceAuth, (m) => ({ ...m, docHash: DOC_2 })));
  check('a signature over another document is refused (400)', other.status === 400, msg(other));
  const okA = await submit(aliceAuth, await sigFor(alice, aliceAuth));
  check('the principal signs the document hash with her wallet (201)', okA.status === 201 && okA.data.signedCount === 1, msg(okA));
  check('signing twice is refused (409)', (await submit(aliceAuth, await sigFor(alice, aliceAuth))).status === 409);
  check("now it is the agent's turn", (await signing(bobAuth)).yourTurn === true);
  const sealEarly = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('one signature of two is still not enough (400)', sealEarly.status === 400 && /1 of 2/.test(msg(sealEarly)), msg(sealEarly));
  const okB = await submit(bobAuth, await sigFor(bob, bobAuth));
  check('the agent signs (201): everyone has signed', okB.status === 201 && okB.data.signedCount === 2, msg(okB));

  // ---- 7. notary seals and mints ---------------------------------------------------------------------------
  const signed = (await axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth)).data;
  const env = JSON.parse(signed.caEnvelope);
  const dbParties = signed.parties; // notary view carries the commitments
  const expectedRoot = partiesRoot(dbParties.map((p: any) => ({ address: p.address, role: p.role, commitment: p.commitment })));
  check("the notary's signature covers the document, the rules and the parties root", signed.state === 'SIGNED_CA' && env.payload.profileHash === poa.hash && env.payload.partiesRoot === expectedRoot && env.payload.docHash === DOC);
  check('the office seal and a time-stamp were made together with the notary signature', signed.sealed === true && !!signed.orgSeal && !!signed.timestampToken && env.payload.orgSealHash === '0x' + createHash('sha256').update(Buffer.from(JSON.parse(signed.orgSeal).signature, 'hex')).digest('hex'));
  const minted = (await axios.post(`${API}/api/cases/${c.id}/mint`, {}, nAuth)).data;
  check('the certificate is minted with a public number', minted.state === 'NOTARIZED_MINTED' && /^CC-\d{4}-\d{6}$/.test(minted.certificateNumber), `${minted.certificateNumber} token=${minted.sbtTokenId}`);

  // ---- 8. what the chain says ----------------------------------------------------------------------------
  const dep = JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_FILE || path.join(__dirname, '../../smart-contracts/deployments/localhost.json'), 'utf8'));
  const provider = new ethers.JsonRpcProvider(RPC);
  const wf = new ethers.Contract(dep.contracts.NotarizationWorkflow, [
    'function caseInfo(uint256) view returns (bytes32 profileId, bytes32 profileHash, uint64 expiresAt, uint8 channel, uint64 noticeEnd, uint8 partyCount, uint8 joinedCount, uint8 signedCount, bool partySignaturesRequired, bytes32 partiesRoot)',
    'function isValid(uint256) view returns (bool)',
  ], provider);
  const sbt = new ethers.Contract(dep.contracts.NotarizationSBT, ['function ownerOf(uint256) view returns (address)', 'function locked(uint256) view returns (bool)'], provider);
  const info = await wf.caseInfo(c.onChainId);
  check('on-chain: rules hash, two parties joined and signed', info.profileHash === poa.hash && info.partyCount === 2n && info.joinedCount === 2n && info.signedCount === 2n);
  check('on-chain: the contract computed the same parties root the backend signed', info.partiesRoot === expectedRoot, `${info.partiesRoot.slice(0, 14)}…`);
  check('on-chain: the certificate is valid and has the agreed expiry', (await wf.isValid(c.onChainId)) === true && Math.abs(Number(info.expiresAt) - Math.floor(Date.parse(expiresAt) / 1000)) <= 1);
  check('the one SBT belongs to the principal and is soulbound', (await sbt.ownerOf(minted.sbtTokenId)) === alice.address && (await sbt.locked(minted.sbtTokenId)));

  // ---- 9. public verification --------------------------------------------------------------------------------
  const v = (await axios.get(`${API}/api/notarization/verify/${minted.certificateNumber}`)).data;
  check('public verification by certificate number finds the case certificate on the chain', v.valid === true && v.source === 'blockchain' && v.certificateNumber === minted.certificateNumber);
  check('verification shows the rules, expiry, and who signed — by role, not by name', v.case?.profileId === 'POA' && v.case.expired === false && v.case.parties.length === 2 && v.case.parties.every((p: any) => p.signed) && !JSON.stringify(v.case).includes('did:') && !JSON.stringify(v.case).includes('0x' + alice.address.slice(2).toLowerCase()));
  check("the notary's CA signature is re-validated against the parties root and matches the chain", v.caValidation?.valid === true && v.caValidation?.matchesOnChain === true, v.caValidation?.errors?.join(';'));
  check('verification checks the office seal and the time-stamp too', v.caValidation?.orgSeal?.valid === true && v.caValidation?.timestamp?.valid === true && v.caValidation.timestamp.simulated === true, JSON.stringify(v.caValidation?.errors));
  const delivered = (await axios.get(`${API}/api/cases/${c.id}/events`, nAuth)).data.filter((e: any) => e.type === 'CERTIFICATE_DELIVERED');
  check('the certificate was handed to both parties (simulated delivery)', delivered.length === 2);
  const rec = (await axios.post(`${API}/api/notarization/reconcile`, {}, nAuth)).data;
  check('reconcile does not report the case request as an orphan', !rec.orphans.some((o: any) => o.docHash === DOC), JSON.stringify(rec.orphans.filter((o: any) => o.docHash === DOC)));

  // ---- 10. a second case: a seat left empty blocks the notary ---------------------------------------------------
  const second = await create({ profileId: 'POA', docHash: DOC_2, docName: 'poa2.pdf', parties, ...(await evidence(alice, DOC_2)) });
  check('a second case opens for another document (201)', second.status === 201, msg(second));
  const blocked = await status(axios.post(`${API}/api/cases/${second.data.id}/video-session`, {}, nAuth));
  check('with the agent still not joined, verification is refused (400)', blocked.status === 400, msg(blocked));
  const sig2 = await status(axios.post(`${API}/api/cases/${second.data.id}/signatures`, { signature: '0x' + '11'.repeat(65) }, { headers: { Authorization: `Bearer ${second.data.citizenToken}` } }));
  check('and the principal cannot sign before verification (400)', sig2.status === 400, msg(sig2));
  check("one case's token cannot read another case (403)", (await status(axios.get(`${API}/api/cases/${second.data.id}`, aliceAuth))).status === 403);

  const shortReason = await status(axios.post(`${API}/api/cases/${second.data.id}/reject`, { reason: 'no' }, nAuth));
  check('refusing needs a reason (400)', shortReason.status === 400);
  const refused = await axios.post(`${API}/api/cases/${second.data.id}/reject`, { reason: 'The document is not a power of attorney.' }, nAuth);
  const asParty = await axios.get(`${API}/api/cases/${second.data.id}`, { headers: { Authorization: `Bearer ${second.data.citizenToken}` } });
  check('the notary refuses the case with a reason; the parties can read it', refused.data.rejected === true && String(asParty.data.rejectReason).includes('not a power of attorney'));
  check('a refused case takes no more steps (409)', (await status(axios.post(`${API}/api/cases/${second.data.id}/video-session`, {}, nAuth))).status === 409);

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll multi-party case checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e.response?.data || e); process.exit(1); });
