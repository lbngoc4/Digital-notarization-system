/*
 * End-to-end check of the light certifications (certified copy, signature certification, batch anchoring with Merkle
 * proofs) and of the life of an issued certificate (amend and cancel by everyone who signed, technical correction,
 * copies, court revocation). Run by `npm run test:e2e` after e2e-inheritance.ts.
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
    alice: { citizenId: '001085012345', wallet: walletAt(3), secret: '111111111111111111111111111111' }, // principal
    bob: { citizenId: '079090023456', wallet: walletAt(5), secret: '222222222222222222222222222222' }, // agent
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
  const carol = walletAt(6); // never joins: only a wallet address
  const m = (r: any) => msg(r);
  const hashOf = (b: Buffer) => '0x' + createHash('sha256').update(b).digest('hex');
  const nl = (await axios.post(`${API}/api/auth/notary/login`, { username: 'notary1', password: process.env.NOTARY_DEMO_PASSWORD || 'notary123' })).data;
  const nAuth = { headers: { Authorization: `Bearer ${nl.accessToken}` } };
  const dep = JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_FILE || path.join(__dirname, '../../smart-contracts/deployments/localhost.json'), 'utf8'));
  const provider = new ethers.JsonRpcProvider(RPC);

  // ---- 1. light certifications ---------------------------------------------------------------------------------------------
  const rules = (await axios.get(`${API}/api/certifications/rules`)).data;
  check('the rules are public: what a signature may be certified for, and what is a transaction', rules.signatureAllowed.includes('APPLICATION') && rules.signatureBlocked.includes('CONTRACT') && rules.signatureBlocked.includes('WILL'));
  const copyBody = (tag: string, o: any = {}) => ({ docHash: hashOf(Buffer.from(tag)), docName: `${tag}.pdf`, pageCount: 2, originalSighted: true, ...o });
  const sigBody = (tag: string, o: any = {}) => ({ docHash: hashOf(Buffer.from(tag)), docName: `${tag}.pdf`, documentKind: 'APPLICATION', signerDid: alice.did, signedInPresence: true, ...o });
  const noAuth = await status(axios.post(`${API}/api/certifications/copy`, copyBody('x')));
  check('certifying needs a notary (401)', noAuth.status === 401);
  const unseen = await status(axios.post(`${API}/api/certifications/copy`, copyBody('x', { originalSighted: false }), nAuth));
  check('a copy without the original seen is refused (400)', unseen.status === 400, m(unseen));
  const contract = await status(axios.post(`${API}/api/certifications/signature`, sigBody('c', { documentKind: 'CONTRACT' }), nAuth));
  check('a signature on a contract is not certified: it must be notarized (400)', contract.status === 400 && /has to be notarized/.test(m(contract)), m(contract));
  const willSig = await status(axios.post(`${API}/api/certifications/signature`, sigBody('w', { documentKind: 'WILL' }), nAuth));
  check('nor on a will (400)', willSig.status === 400);
  const absent = await status(axios.post(`${API}/api/certifications/signature`, sigBody('a', { signedInPresence: false }), nAuth));
  check('a signature not made in front of the notary is refused (400)', absent.status === 400, m(absent));
  const odd = await status(axios.post(`${API}/api/certifications/signature`, sigBody('o', { documentKind: 'WHATEVER' }), nAuth));
  check('an unknown kind of paper is refused (400)', odd.status === 400);

  const c1 = (await axios.post(`${API}/api/certifications/copy`, copyBody('copy-one'), nAuth)).data;
  const c2 = (await axios.post(`${API}/api/certifications/copy`, copyBody('copy-two'), nAuth)).data;
  const s1 = (await axios.post(`${API}/api/certifications/signature`, sigBody('application'), nAuth)).data;
  check('copies are numbered SAO-<year>-<seq>, signatures CTCK-<year>-<seq>, each register on its own', c1.number === `SAO-${year}-000001` && c2.number === `SAO-${year}-000002` && s1.number === `CTCK-${year}-000001`, `${c1.number} ${c2.number} ${s1.number}`);
  check('no token, no case: only a register entry', !c1.sbtTokenId && c1.anchored === false);
  const before = (await axios.get(`${API}/api/certifications/verify/${c1.number}`)).data;
  check('before anchoring it verifies as issued, not yet anchored', before.intact === true && before.anchored === false);
  const anchored = await status(axios.post(`${API}/api/certifications/anchor`, {}, nAuth));
  check('the notary anchors all three as one batch (200)', anchored.status === 200 && anchored.data.count === 3, m(anchored));
  const anchor = new ethers.Contract(dep.contracts.CertificationAnchor, ['function getBatch(uint256) view returns (tuple(bytes32 root, uint32 count, uint64 anchoredAt))'], provider);
  const onChain = await anchor.getBatch(anchored.data.batchId);
  check('on-chain: the batch root and count are what the backend reported', onChain.root === anchored.data.root && Number(onChain.count) === 3);
  for (const n of [c1.number, c2.number, s1.number]) {
    const v = (await axios.get(`${API}/api/certifications/verify/${n}`)).data;
    check(`${n} verifies against the on-chain root with its Merkle proof`, v.anchored === true && v.anchor.proofValid === true && v.anchor.root === onChain.root);
  }
  const again = await status(axios.post(`${API}/api/certifications/anchor`, {}, nAuth));
  check('anchoring again with nothing new is refused (400)', again.status === 400, m(again));
  check('the public view does not carry the signer', !JSON.stringify((await axios.get(`${API}/api/certifications/verify/${s1.number}`)).data).includes(alice.did));
  check('an unknown number is not found (404)', (await status(axios.get(`${API}/api/certifications/verify/SAO-${year}-000099`))).status === 404);

  // ---- 2. the life of a power of attorney ---------------------------------------------------------------------------------------
  const pdf = async (tag: string) => { const d = await PDFDocument.create(); d.addPage().drawText(tag); return Buffer.from(await d.save()); };
  const evidence = async (p: any, docHash: string) => {
    const ch = (await axios.post(`${API}/api/auth/citizen/challenge`, { citizenAddress: p.address, citizenDid: p.did, docHash, documentType: 'POA' })).data;
    const { domain, types, message } = ch.typedData;
    return { citizenDid: p.did, vc: p.vc, zkpProof: { proof: p.proof.proof, publicSignals: p.proof.publicSignals }, nonce: ch.nonce, walletSignature: await p.wallet.signTypedData(domain, types, message) };
  };
  const parties = [{ role: 'PRINCIPAL', address: alice.address }, { role: 'AGENT', address: bob.address }];
  const open = async (tag: string, o: any = {}) => {
    const doc = await pdf(tag);
    const docHash = hashOf(doc);
    return { doc, docHash, res: await status(axios.post(`${API}/api/cases`, { profileId: 'POA', docHash, docName: `${tag}.pdf`, parties, ...(await evidence(alice, docHash)), ...o })) };
  };
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('signer')]);

  /** One whole power of attorney (or amendment / cancellation of one), through to the certificate. */
  async function mint(tag: string, o: any = {}) {
    const { doc, docHash, res } = await open(tag, o);
    if (res.status !== 201) throw new Error(`could not open ${tag}: ${JSON.stringify(res.data)}`);
    const c = res.data;
    const aliceAuth = { headers: { Authorization: `Bearer ${c.citizenToken}` } };
    const joined = (await axios.post(`${API}/api/cases/${c.id}/join`, { citizenAddress: bob.address, ...(await evidence(bob, docHash)) })).data;
    const bobAuth = { headers: { Authorization: `Bearer ${joined.citizenToken}` } };
    const roomA = c.parties[0].videoRoomId, roomB = c.parties[1].videoRoomId;
    const socks = [await joinRoom('notary', roomA, nl.accessToken), await joinRoom('citizen', roomA, c.citizenToken), await joinRoom('notary', roomB, nl.accessToken), await joinRoom('citizen', roomB, joined.citizenToken)];
    for (let i = 0; i < 2; i++) for (const s of socks) await upload(s.socket, i);
    await sleep((MIN_SESSION + 1) * 1000);
    for (const s of socks) await upload(s.socket, 2);
    await axios.post(`${API}/api/cases/${c.id}/video-session`, {}, nAuth);
    socks.forEach((s) => s.socket.close());
    const f = new FormData(); f.append('file', new Blob([new Uint8Array(doc)]), `${tag}.pdf`);
    await axios.post(`${API}/api/cases/${c.id}/document`, f, aliceAuth);
    for (const auth of [aliceAuth, bobAuth]) { const pf = new FormData(); pf.append('file', new Blob([new Uint8Array(PNG)]), 's.png'); await axios.post(`${API}/api/cases/${c.id}/evidence`, pf, auth); }
    for (const [p, auth] of [[alice, aliceAuth], [bob, bobAuth]] as any[]) {
      const t = (await axios.get(`${API}/api/cases/${c.id}/signing`, auth)).data.typedData;
      await axios.post(`${API}/api/cases/${c.id}/signatures`, { signature: await p.wallet.signTypedData(t.domain, t.types, t.message) }, auth);
    }
    await axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth);
    const minted = (await axios.post(`${API}/api/cases/${c.id}/mint`, {}, nAuth)).data;
    return { id: c.id as string, number: minted.certificateNumber as string, aliceAuth, bobAuth, tokenId: minted.sbtTokenId };
  }
  const verify = async (n: string) => (await axios.get(`${API}/api/notarization/verify/${n}`)).data;

  console.log('      …minting the power of attorney (a video check is part of it)');
  const orig = await mint('original poa');
  check('the original power of attorney is issued and valid', (await verify(orig.number)).valid === true, orig.number);

  const oneParty = await open('cancel by one', { amendsCaseId: orig.id, amendKind: 'CANCEL', parties: [{ role: 'PRINCIPAL', address: alice.address }, { role: 'AGENT', address: carol.address }] });
  check('a cancellation without everyone who signed is refused (400)', oneParty.res.status === 400 && /Everyone who signed the original must agree/.test(m(oneParty.res)), m(oneParty.res));
  const noKind = await open('no kind', { amendsCaseId: orig.id });
  check('an amendment must say what it does (400)', noKind.res.status === 400, m(noKind.res));
  const ghost = await open('ghost', { amendsCaseId: '00000000-0000-0000-0000-000000000000', amendKind: 'CANCEL' });
  check('an unknown certificate cannot be amended (404)', ghost.res.status === 404, m(ghost.res));

  const corr = await status(axios.post(`${API}/api/cases/${orig.id}/corrections`, { text: 'The agent surname was misspelt on the cover page.' }, nAuth));
  check('the notary attaches a technical correction (201)', corr.status === 201, m(corr));
  const asParty = await status(axios.post(`${API}/api/cases/${orig.id}/corrections`, { text: 'I would like another name please' }, orig.aliceAuth));
  check('a party cannot attach a correction (401/403)', asParty.status === 401 || asParty.status === 403);
  const copy1 = await status(axios.post(`${API}/api/cases/${orig.id}/copies`, {}, orig.bobAuth));
  check('a party may have a certified copy, numbered from the certificate (201)', copy1.status === 201 && copy1.data.number === `${orig.number}/BS-1`, m(copy1));
  const copyN = await status(axios.post(`${API}/api/cases/${orig.id}/copies`, {}, nAuth));
  check('the notary needs a reason to issue one (400)', copyN.status === 400, m(copyN));
  const vOrig = await verify(orig.number);
  check('verification shows the correction and the number of copies', vOrig.case.corrections.length === 1 && vOrig.case.copiesIssued === 1);

  console.log('      …minting an amendment');
  const amend = await mint('amendment poa', { amendsCaseId: orig.id, amendKind: 'AMEND' });
  const vo2 = await verify(orig.number);
  check('the amendment is listed with the original, which stays valid', vo2.valid === true && vo2.case.amendments.some((a: any) => a.certificateNumber === amend.number && a.kind === 'AMEND'));
  check('the amendment shows what it amends', (await verify(amend.number)).case.amends.certificateNumber === orig.number);

  console.log('      …minting a cancellation');
  const cancel = await mint('cancellation poa', { amendsCaseId: orig.id, amendKind: 'CANCEL' });
  const vo3 = await verify(orig.number);
  check('once the cancellation is issued the original is no longer valid, and says by which', vo3.valid === false && vo3.case.cancelled?.by === cancel.number, JSON.stringify(vo3.case.cancelled));
  const abi = new ethers.Contract(dep.contracts.NotarizationSBT, ['function getRecord(uint256) view returns (tuple(bytes32 docHash, bytes32 videoSessionHash, string ipfsCid, string notaryDid, bytes notarySignature, uint256 digitalTimestamp, uint256 blockNumber, uint8 status, string citizenDid, string documentType))'], provider);
  check('on-chain: the original token is revoked', Number((await abi.getRecord(orig.tokenId)).status) === 1);
  const late = await open('too late', { amendsCaseId: orig.id, amendKind: 'AMEND' });
  check('a cancelled certificate takes no amendment (409)', late.res.status === 409, m(late.res));
  const lateCopy = await status(axios.post(`${API}/api/cases/${orig.id}/copies`, {}, orig.aliceAuth));
  check('nor a copy (409)', lateCopy.status === 409, m(lateCopy));

  const asNotary = await status(axios.post(`${API}/api/cases/${amend.id}/court-revoke`, { courtDecision: 'Decision 12/2026/QD-TA, district court', reason: 'The amendment was obtained by deceit.' }, nAuth));
  check('a notary cannot revoke a certificate (401/403)', asNotary.status === 401 || asNotary.status === 403, m(asNotary));
  const al = await axios.post(`${API}/api/auth/notary/login`, { username: 'admin1', password: process.env.ADMIN_DEMO_PASSWORD || 'admin123' });
  const aAuth = { headers: { Authorization: `Bearer ${al.data.accessToken}` } };
  const court = await status(axios.post(`${API}/api/cases/${amend.id}/court-revoke`, { courtDecision: 'Decision 12/2026/QD-TA, district court', reason: 'The amendment was obtained by deceit.' }, aAuth));
  check('an administrator revokes a certificate on a court decision (200)', court.status === 200 && court.data?.revokedOnChain === true, m(court));
  const vc = await verify(amend.number);
  check('the decision is recorded and shown; the certificate is not valid', vc.valid === false && /12\/2026/.test(vc.case.cancelled?.court ?? ''));

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll lifecycle checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e.response?.data || e); process.exit(1); });
