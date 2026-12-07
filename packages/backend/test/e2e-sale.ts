/*
 * End-to-end check of a real-estate sale against running services (hardhat node, mock issuer, backend): the asset
 * lock on-chain, the (simulated) registry checks, pages acknowledged one by one, and the release of the locks when
 * the notary refuses. Run by `npm run test:e2e` after e2e-cases.ts; needs ASSET_REGISTRY_PATH (the backend reads it too).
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
    alice: { citizenId: '001085012345', wallet: walletAt(3), secret: '111111111111111111111111111111' }, // seller
    bob: { citizenId: '079090023456', wallet: walletAt(5), secret: '222222222222222222222222222222' }, // buyer
    carol: { citizenId: '031080034567', wallet: walletAt(6), secret: '333333333333333333333333333333' }, // not an owner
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

  // the simulated registry, as the backend reads it
  const asset = (key: string, status: string, ownerDids: string[], note?: string) => ({ key, description: key, status, ownerDids, note });
  const setRegistry = (rows: any[]) => fs.writeFileSync(REGISTRY, JSON.stringify(rows));
  const base = [
    asset('LAND:E2E100', 'CLEAR', [alice.did]),
    asset('LAND:E2E200', 'RESTRAINED', [alice.did], 'enforcement'),
    asset('LAND:E2E300', 'MORTGAGED', [alice.did], 'bank'),
    asset('LAND:E2E500', 'CLEAR', [alice.did]),
  ];
  setRegistry(base);

  const pdf = async (pages: number, tag: string) => {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) d.addPage().drawText(`${tag} page ${i + 1}`);
    return Buffer.from(await d.save());
  };
  const hashOf = (b: Buffer) => '0x' + createHash('sha256').update(b).digest('hex');
  const SALE = await pdf(3, 'sale');
  const DOC = hashOf(SALE);

  const evidence = async (p: any, docHash: string) => {
    const ch = (await axios.post(`${API}/api/auth/citizen/challenge`, { citizenAddress: p.address, citizenDid: p.did, docHash, documentType: 'REAL_ESTATE_SALE' })).data;
    const { domain, types, message } = ch.typedData;
    return { citizenDid: p.did, vc: p.vc, zkpProof: { proof: p.proof.proof, publicSignals: p.proof.publicSignals }, nonce: ch.nonce, walletSignature: await p.wallet.signTypedData(domain, types, message) };
  };
  const parties = [{ role: 'SELLER', address: alice.address }, { role: 'BUYER', address: bob.address }];
  const open = async (o: any = {}) => {
    const docHash = o.docHash ?? DOC;
    const opener = o.opener ?? alice;
    return status(axios.post(`${API}/api/cases`, { profileId: 'REAL_ESTATE_SALE', docHash, docName: 'sale.pdf', assetRef: 'E2E100', parties, ...(await evidence(opener, docHash)), ...o, opener: undefined }));
  };

  const profiles = (await axios.get(`${API}/api/cases/profiles`)).data;
  const sale = profiles.find((p: any) => p.id === 'REAL_ESTATE_SALE');
  check('the sale profile is public: sellers, buyers, asset, pages signed one by one', !!sale && sale.signPerPage === true && sale.assetRef?.kind === 'LAND' && sale.roles.map((r: any) => r.name).join() === 'SELLER,BUYER');

  // ---- 1. the registry decides before anything reaches the chain -----------------------------------------
  const m = (r: any) => msg(r);
  const noAsset = await open({ assetRef: undefined });
  check('a sale without the asset is refused (400)', noAsset.status === 400, m(noAsset));
  const restrained = await open({ assetRef: 'E2E200' });
  check('an asset under restraint is refused (400)', restrained.status === 400 && /restrained/.test(m(restrained)), m(restrained));
  const mortgaged = await open({ assetRef: 'E2E300' });
  check('a mortgaged asset is refused (400)', mortgaged.status === 400 && /mortgaged/.test(m(mortgaged)), m(mortgaged));
  const unknown = await open({ assetRef: 'E2E999' });
  check('an asset that is not in the registry is refused (400)', unknown.status === 400 && /not in the land registry/.test(m(unknown)), m(unknown));
  const stranger = await open({ opener: carol, parties: [{ role: 'SELLER', address: carol.address }, { role: 'BUYER', address: bob.address }] });
  check('a seller who is not the recorded owner is refused (400)', stranger.status === 400 && /not a recorded owner/.test(m(stranger)), m(stranger));

  // ---- 2. a real sale ----------------------------------------------------------------------------------------
  const opened = await open();
  check('alice opens the sale of asset E2E100 (201)', opened.status === 201 && opened.data.assetRef === 'E2E100', m(opened));
  const c = opened.data;
  check('the registry answers are kept with the case', c.checks.some((x: any) => x.kind === 'ASSET_REGISTRY' && x.result === 'CLEAR') && c.checks.some((x: any) => x.kind === 'ASSET_OWNER' && x.result === 'CLEAR'));
  const aliceAuth = { headers: { Authorization: `Bearer ${c.citizenToken}` } };

  const otherDoc = await pdf(2, 'another contract');
  const twice = await open({ docHash: hashOf(otherDoc) });
  check('another document about the same asset is refused (409), whatever its hash', twice.status === 409 && /asset already has an active/.test(m(twice)), m(twice));

  const dep = JSON.parse(fs.readFileSync(process.env.DEPLOYMENT_FILE || path.join(__dirname, '../../smart-contracts/deployments/localhost.json'), 'utf8'));
  const wf = new ethers.Contract(dep.contracts.NotarizationWorkflow, [
    'function activeRequestOfAsset(bytes32) view returns (uint256)',
    'function assetOfRequest(uint256) view returns (bytes32)',
  ], new ethers.JsonRpcProvider(RPC));
  const assetKey = ethers.id('LAND:E2E100');
  check('on-chain: the asset is locked by this request', (await wf.activeRequestOfAsset(assetKey)).toString() === c.onChainId && (await wf.assetOfRequest(c.onChainId)) === assetKey);

  const joined = await status(axios.post(`${API}/api/cases/${c.id}/join`, { citizenAddress: bob.address, ...(await evidence(bob, DOC)) }));
  check('the buyer joins (201); buyers are not checked as owners', joined.status === 201, m(joined));
  const bobAuth = { headers: { Authorization: `Bearer ${joined.data.citizenToken}` } };

  // ---- 3. each party meets the notary; the document is stored; pages --------------------------------------------
  const nl = (await axios.post(`${API}/api/auth/notary/login`, { username: 'notary1', password: process.env.NOTARY_DEMO_PASSWORD || 'notary123' })).data;
  const nAuth = { headers: { Authorization: `Bearer ${nl.accessToken}` } };
  const roomA = c.parties[0].videoRoomId, roomB = c.parties[1].videoRoomId;
  const socks = [await joinRoom('notary', roomA, nl.accessToken), await joinRoom('citizen', roomA, c.citizenToken), await joinRoom('notary', roomB, nl.accessToken), await joinRoom('citizen', roomB, joined.data.citizenToken)];
  check('the notary and each party join their own room', socks.every((s) => s.ok));
  for (let i = 0; i < 2; i++) for (const s of socks) await upload(s.socket, i);
  console.log(`      …both sessions stay connected for ${MIN_SESSION + 1}s`);
  await sleep((MIN_SESSION + 1) * 1000);
  for (const s of socks) await upload(s.socket, 2);
  const sealed = await status(axios.post(`${API}/api/cases/${c.id}/video-session`, {}, nAuth));
  check('both sessions are sealed', sealed.status === 200 && sealed.data.state === 'VIDEO_VERIFIED', m(sealed));
  socks.forEach((s) => s.socket.close());

  const form = (b: Buffer) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(b)]), 'sale.pdf'); return f; };
  check('the document is stored (201) and cut into three pages', (await axios.post(`${API}/api/cases/${c.id}/document`, form(SALE), aliceAuth)).data.pageCount === 3);

  const signing = (auth: any) => axios.get(`${API}/api/cases/${c.id}/signing`, auth).then((r) => r.data);
  const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('signer')]);
  const photo = (auth: any) => { const f = new FormData(); f.append('file', new Blob([new Uint8Array(PNG)]), 's.png'); return axios.post(`${API}/api/cases/${c.id}/evidence`, f, auth); };
  await photo(aliceAuth); await photo(bobAuth);

  const sig = async (p: any, auth: any) => { const t = (await signing(auth)).typedData; return p.wallet.signTypedData(t.domain, t.types, t.message); };
  const pageSig = async (p: any, auth: any, mutate?: (m: any) => any) => { const t = (await signing(auth)).pagesTypedData; return p.wallet.signTypedData(t.domain, t.types, mutate ? mutate(t.message) : t.message); };
  const submit = (auth: any, signature: string, pagesSignature?: string) => status(axios.post(`${API}/api/cases/${c.id}/signatures`, { signature, pagesSignature }, auth));

  const info = await signing(bobAuth);
  check('each party is shown the page hashes they will acknowledge', info.pages?.count === 3 && info.pagesTypedData.message.pageHashes.length === 3);
  const noPages = await submit(bobAuth, await sig(bob, bobAuth));
  check('signing without acknowledging the pages is refused (400)', noPages.status === 400 && /Acknowledge every page/.test(m(noPages)), m(noPages));
  const fewPages = await submit(bobAuth, await sig(bob, bobAuth), await pageSig(bob, bobAuth, (mm) => ({ ...mm, pageHashes: mm.pageHashes.slice(0, 2) })));
  check('acknowledging only some of the pages is refused (400)', fewPages.status === 400, m(fewPages));
  const wrongWallet = await submit(bobAuth, await sig(bob, bobAuth), await pageSig(alice, bobAuth));
  check("another wallet's page acknowledgement is refused (400)", wrongWallet.status === 400, m(wrongWallet));
  const bobFirst = await submit(bobAuth, await sig(bob, bobAuth), await pageSig(bob, bobAuth));
  check('the buyer signs first: a sale has no signing order (201)', bobFirst.status === 201, m(bobFirst));
  const aliceSigned = await submit(aliceAuth, await sig(alice, aliceAuth), await pageSig(alice, aliceAuth));
  check('the seller signs (201)', aliceSigned.status === 201 && aliceSigned.data.signedCount === 2, m(aliceSigned));

  // ---- 4. a restraint arrives before the notary seals --------------------------------------------------------------
  setRegistry([asset('LAND:E2E100', 'RESTRAINED', [alice.did], 'a restraint arrived'), ...base.slice(1)]);
  const blocked = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('a restraint that arrives meanwhile blocks the notary seal (400)', blocked.status === 400 && /restrained/.test(m(blocked)), m(blocked));
  const asked = await axios.post(`${API}/api/cases/${c.id}/checks`, {}, nAuth);
  check('the notary can ask again by hand: the answer is "not ok" and kept', asked.data.ok === false && asked.data.checks.some((x: any) => x.result === 'RESTRAINED'));
  setRegistry(base);
  const sealedCase = await status(axios.post(`${API}/api/cases/${c.id}/sign`, {}, nAuth));
  check('once the restraint is lifted the notary seals (200)', sealedCase.status === 200 && sealedCase.data.state === 'SIGNED_CA', m(sealedCase));
  const minted = (await axios.post(`${API}/api/cases/${c.id}/mint`, {}, nAuth)).data;
  check('the certificate is minted', minted.state === 'NOTARIZED_MINTED' && !!minted.certificateNumber, minted.certificateNumber);

  const v = (await axios.get(`${API}/api/notarization/verify/${minted.certificateNumber}`)).data;
  check('verification: valid, asset consulted, three pages acknowledged by both parties, asset itself not shown', v.valid === true && v.case.assetChecked === true && v.case.pageCount === 3 && v.case.pagesAcknowledged === 2 && !JSON.stringify(v).includes('E2E100'));
  check('the asset stays locked after the mint', (await wf.activeRequestOfAsset(assetKey)).toString() === c.onChainId);

  // ---- 5. refusing frees the locks ---------------------------------------------------------------------------------
  const DOC5 = hashOf(await pdf(1, 'refused'));
  const second = await open({ docHash: DOC5, assetRef: 'E2E500' });
  check('a second sale on another asset opens (201)', second.status === 201, m(second));
  const key5 = ethers.id('LAND:E2E500');
  check('on-chain: that asset is locked too', (await wf.activeRequestOfAsset(key5)).toString() === second.data.onChainId);
  const refused = await axios.post(`${API}/api/cases/${second.data.id}/reject`, { reason: 'The seller could not show the land certificate.' }, nAuth);
  check('the notary refuses it with a reason', refused.data.rejected === true);
  check('on-chain: the asset and the document are free again', (await wf.activeRequestOfAsset(key5)).toString() === '0');
  const again = await open({ docHash: DOC5, assetRef: 'E2E500' });
  check('the same asset and document can be brought again (201)', again.status === 201, m(again));

  console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll sale checks passed');
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e.response?.data || e); process.exit(1); });
