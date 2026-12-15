import { createHash } from 'crypto';
import { HDNodeWallet, Wallet } from 'ethers';
import { WorkflowState as S } from '../../entities/notarization-request.entity';
import { PartyStatus } from '../../entities/case.entity';
import { CaseService } from './case.service';
import { partiesRoot, profileHash, roleKey } from './case-profile';

const DOC = Buffer.from('power of attorney text');
const DOC_HASH = '0x' + createHash('sha256').update(DOC).digest('hex');

const alice = Wallet.createRandom();
const bob = Wallet.createRandom();
const eve = Wallet.createRandom();

class FakeRepo<T extends { id?: any }> {
  rows: any[] = [];
  manager: any = { query: jest.fn(async () => [{ n: null }]) };
  create = (o: any) => ({ ...o });
  private match(where: any, r: any) {
    return Object.entries(where || {}).every(([k, v]) => r[k] === v);
  }
  async findOne({ where }: any) {
    return this.rows.filter((r) => this.match(where, r)).slice(-1)[0] ?? null;
  }
  async find(opts?: any) {
    const hit = this.rows.filter((r) => this.match(opts?.where, r));
    if (opts?.order) {
      const [[k, dir]] = Object.entries(opts.order) as [string, string][];
      hit.sort((a, b) => (a[k] < b[k] ? -1 : 1) * (dir === 'DESC' ? -1 : 1));
    }
    return hit;
  }
  async save(o: any) {
    if (o.id === undefined) o.id = `id-${this.rows.length + 1}`;
    if (!this.rows.includes(o)) this.rows.push(o);
    return o;
  }
}

const DOMAIN = { name: 'NotarizationWorkflow', version: '1', chainId: 31337, verifyingContract: '0x' + '12'.repeat(20) };

function setup() {
  const cases = new FakeRepo<any>();
  const parties = new FakeRepo<any>();
  const signatures = new FakeRepo<any>();
  const events = new FakeRepo<any>();
  const evidenceRepo = new FakeRepo<any>();
  const checksRepo = new FakeRepo<any>();
  const complaintsRepo = new FakeRepo<any>();
  const notesRepo = new FakeRepo<any>();
  const registry: any = { lookup: jest.fn((key: string) => ({ found: true, record: { key, description: 'd', status: 'CLEAR', ownerDids: [] }, source: 'SIMULATED_REGISTRY', checkedAt: 'now' })) };
  const chain: any = {
    isConnected: true,
    initiateCase: jest.fn(async () => ({ requestId: '7', txHash: 'tx' })),
    joinCase: jest.fn(async () => 'tx'),
    recordVideoSession: jest.fn(async () => 'tx'),
    submitPartySignature: jest.fn(async () => 'tx'),
    submitCASignature: jest.fn(async () => 'tx'),
    mintNotarization: jest.fn(async () => ({ tokenId: '5', txHash: 'tx' })),
    getSigningDomain: jest.fn(async () => DOMAIN),
    getCaseInfo: jest.fn(async () => ({ partiesRoot: '' })),
    now: jest.fn(async () => Math.floor(Date.now() / 1000)),
  };
  const sessions: any = {
    seal: jest.fn(async (room: string) => ({ videoSessionHash: '0x' + createHash('sha256').update(room).digest('hex'), startedAtUnix: 100, endedAtUnix: 200 })),
    getEvidence: jest.fn(async () => null),
  };
  const pki: any = {
    caOfNotary: jest.fn(async () => 'VNPT-CA'),
    signAsNotary: jest.fn(async (_id: string, payload: any) => ({ signature: 'ab'.repeat(64), payload })),
    validateEnvelope: jest.fn(async () => ({ valid: true, errors: [] })),
    orgDidOf: (id: string) => `did:org:${id}`,
    signAsOrg: jest.fn(async (_id: string, payload: any) => ({ signature: 'cd'.repeat(64), payload, certChain: [] })),
    validateOrgSeal: jest.fn(async () => ({ valid: true, errors: [] })),
    timestamp: jest.fn(async (digest: string) => ({ payload: { digest, genTime: new Date().toISOString() }, signature: 'ef'.repeat(64), certChain: [] })),
    validateTimestamp: jest.fn(async () => ({ valid: true, errors: [], genTime: 'now' })),
  };
  const identity: any = { verifyVC: jest.fn(async () => ({ valid: true, errors: [] })) };
  const zkp: any = { verifyAgeProof: jest.fn(async () => ({ valid: true })), toSolidity: jest.fn(async () => ({ pA: [], pB: [], pC: [], pubSignals: [] })) };
  const citizenAuth: any = { verifyAndConsume: jest.fn() };
  const auth: any = { issueCitizenToken: jest.fn((c: any) => `token:${c.address}:${c.roomId}`) };
  const stored = new Map<string, Buffer>();
  const storage: any = {
    put: jest.fn(async (buf: Buffer, ctx: string) => (stored.set(ctx, buf), { cid: 'bafytest', size: buf.length, backend: 'local' })),
    get: jest.fn(async (_c: string, ctx: string) => stored.get(ctx)),
  };
  const profiles: any = { list: () => [], ensureRegistered: jest.fn(async () => undefined) };
  const svc = new CaseService(cases as any, parties as any, signatures as any, events as any, chain, sessions, pki, identity, zkp, citizenAuth, auth, storage, profiles, evidenceRepo as any, registry, checksRepo as any, complaintsRepo as any, notesRepo as any);
  return { svc, cases, parties, signatures, events, evidenceRepo, checksRepo, complaintsRepo, notesRepo, registry, chain, sessions, pki, identity, zkp, citizenAuth, profiles, storage };
}

let n = 0;
const evidence = (over: any = {}) => ({
  citizenDid: 'did:key:zAlice',
  vc: { credentialSubject: { id: 'did:key:zAlice' } },
  zkpProof: { proof: { pi_a: [] }, publicSignals: ['1', '2', '3', '4', String(1000 + ++n), '6', '7'] },
  nonce: 'n',
  walletSignature: '0xsig',
  ...over,
});
const createDto = (over: any = {}) => ({
  profileId: 'POA',
  docHash: DOC_HASH,
  docName: 'poa.pdf',
  parties: [{ role: 'PRINCIPAL', address: alice.address }, { role: 'AGENT', address: bob.address }],
  ...evidence(),
  ...over,
});
const notary = { id: 'notary-1', did: 'did:notary:1', address: '0xn' };
const asParty = (c: any, w: { address: string }, roomOf: (a: string) => string) => ({ citizen: { requestId: c.id, address: w.address, roomId: roomOf(w.address.toLowerCase()) } as any });

/** Open a POA, let bob join, seal the video, upload the document: the point where signing opens. */
async function toSigning(ctx: ReturnType<typeof setup>) {
  const opened = await ctx.svc.createCase(createDto() as any);
  const room = (a: string) => ctx.parties.rows.find((p) => p.address === a).videoRoomId;
  await ctx.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any);
  await ctx.svc.recordVideoSession(opened.id, notary);
  await ctx.svc.storeDocument(opened.id, { buffer: DOC }, asParty(opened, alice, room));
  return { id: opened.id, room, a: asParty(opened, alice, room), b: asParty(opened, bob, room) };
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('fake image data')]);
const sign = async (w: HDNodeWallet, ctx: ReturnType<typeof setup>, id: string, actor: any) => {
  await ctx.svc.addSigningPhoto(id, { buffer: PNG }, actor).catch(() => undefined); // every party is photographed before signing
  const info = await ctx.svc.signingInfo(id, actor);
  const { domain, types, message } = info.typedData;
  return w.signTypedData(domain, types, message);
};

describe('opening a case', () => {
  it('refuses an unknown transaction type, wrong parties for the profile, and a bad validity', async () => {
    const { svc, chain } = setup();
    await expect(svc.createCase(createDto({ profileId: 'NOPE' }) as any)).rejects.toThrow(/Unknown transaction type/);
    await expect(svc.createCase(createDto({ parties: [{ role: 'PRINCIPAL', address: alice.address }] }) as any)).rejects.toThrow(/AGENT/);
    await expect(svc.createCase(createDto({ expiresAt: new Date(Date.now() - 1000).toISOString() }) as any)).rejects.toThrow(/future/);
    expect(chain.initiateCase).not.toHaveBeenCalled();
  });

  it('checks the opener (wallet, credential, proof) before touching the chain', async () => {
    const ctx = setup();
    ctx.citizenAuth.verifyAndConsume.mockImplementation(() => { throw new Error('bad wallet signature'); });
    await expect(ctx.svc.createCase(createDto() as any)).rejects.toThrow('bad wallet signature');
    ctx.citizenAuth.verifyAndConsume.mockReset();
    ctx.zkp.verifyAgeProof.mockResolvedValueOnce({ valid: false, error: 'Untrusted issuer' });
    await expect(ctx.svc.createCase(createDto() as any)).rejects.toThrow(/Invalid age proof: Untrusted issuer/);
    ctx.identity.verifyVC.mockResolvedValueOnce({ valid: false, errors: ['expired'] });
    await expect(ctx.svc.createCase(createDto() as any)).rejects.toThrow(/Invalid Verifiable Credential/);
    ctx.identity.verifyVC.mockResolvedValueOnce({ valid: true, errors: [] });
    await expect(ctx.svc.createCase(createDto({ vc: { credentialSubject: { id: 'did:other' } } }) as any)).rejects.toThrow(/does not match/);
    expect(ctx.chain.initiateCase).not.toHaveBeenCalled();
  });

  it('the wallet challenge covers the FIRST party of the list and the profile as transaction type', async () => {
    const ctx = setup();
    await ctx.svc.createCase(createDto() as any);
    expect(ctx.citizenAuth.verifyAndConsume).toHaveBeenCalledWith('n', '0xsig', {
      citizenAddress: alice.address, citizenDid: 'did:key:zAlice', docHash: DOC_HASH, documentType: 'POA',
    });
  });

  it('opens on-chain first, fixes the invitation list, seats only the opener, and gives them a token for their own room', async () => {
    const ctx = setup();
    const res: any = await ctx.svc.createCase(createDto() as any);
    expect(ctx.chain.initiateCase).toHaveBeenCalledTimes(1);
    const arg = ctx.chain.initiateCase.mock.calls[0][0];
    expect(arg.invitees).toEqual([
      { wallet: alice.address, role: roleKey('PRINCIPAL') },
      { wallet: bob.address, role: roleKey('AGENT') },
    ]);
    expect(arg.expiresAt).toBe(0);

    expect(res.onChainId).toBe('7');
    expect(res.profileHash).toBe(profileHash(require('./case-profile').findProfile('POA')));
    expect(res.parties.map((p: any) => [p.role, p.status])).toEqual([['PRINCIPAL', PartyStatus.JOINED], ['AGENT', PartyStatus.INVITED]]);
    const rooms = res.parties.map((p: any) => p.videoRoomId);
    expect(new Set(rooms).size).toBe(2);
    expect(res.citizenToken).toBe(`token:${alice.address.toLowerCase()}:${rooms[0]}`);
    expect(res.parties.every((p: any) => p.zkpProofJson === undefined && p.publicSignals === undefined && p.commitment === undefined)).toBe(true);
  });

  it('nothing is stored when the chain refuses', async () => {
    const ctx = setup();
    ctx.chain.initiateCase.mockRejectedValueOnce({ message: 'x', revert: { name: 'ValidityTooLong' } });
    await expect(ctx.svc.createCase(createDto() as any)).rejects.toThrow(/validity too long/);
    expect(ctx.cases.rows).toHaveLength(0);
    ctx.chain.initiateCase.mockRejectedValueOnce({ message: 'x', reason: 'Workflow: document already has an active notarization' });
    await expect(ctx.svc.createCase(createDto() as any)).rejects.toThrow(/already has an active notarization/);
  });

  it('the same document cannot be opened twice, until the first case is revoked', async () => {
    const ctx = setup();
    await ctx.svc.createCase(createDto() as any);
    await expect(ctx.svc.createCase(createDto() as any)).rejects.toThrow(/already has an active/);
    ctx.cases.rows[0].state = S.REVOKED;
    await ctx.svc.createCase(createDto() as any);
  });

  it('works without the chain: it refuses instead of pretending', async () => {
    const ctx = setup();
    ctx.chain.isConnected = false;
    await expect(ctx.svc.createCase(createDto() as any)).rejects.toThrow(/blockchain is not available/);
  });
});

describe('joining a case', () => {
  const join = (ctx: ReturnType<typeof setup>, id: string, w: { address: string }, over: any = {}) =>
    ctx.svc.joinCase(id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: w.address, ...over } as any);

  it('an invited wallet takes its seat with its own proof; a wallet that was not invited cannot', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    await expect(join(ctx, opened.id, eve)).rejects.toThrow(/not invited/);

    const res: any = await join(ctx, opened.id, bob);
    expect(ctx.chain.joinCase).toHaveBeenCalledWith('7', bob.address.toLowerCase(), 'did:key:zBob', expect.anything());
    expect(res.parties[1].status).toBe(PartyStatus.JOINED);
    expect(res.parties[1].did).toBe('did:key:zBob');
    expect(res.citizenToken).toContain(bob.address.toLowerCase());
    // the wallet challenge is the seat's own: that wallet, this document, this profile
    expect(ctx.citizenAuth.verifyAndConsume).toHaveBeenLastCalledWith('n', '0xsig', {
      citizenAddress: bob.address.toLowerCase(), citizenDid: 'did:key:zBob', docHash: DOC_HASH, documentType: 'POA',
    });
  });

  it('a seat is taken once, and the same person cannot sit twice', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    await join(ctx, opened.id, bob);
    await expect(join(ctx, opened.id, bob)).rejects.toThrow(/already joined/);

    const ctx2 = setup();
    const c2 = await ctx2.svc.createCase(createDto() as any);
    const sameCommitment = ctx2.parties.rows[0].commitment;
    await expect(
      join(ctx2, c2.id, bob, { zkpProof: { proof: {}, publicSignals: ['1', '2', '3', '4', sameCommitment, '6', '7'] } }),
    ).rejects.toThrow(/same person/);
    expect(ctx2.chain.joinCase).not.toHaveBeenCalled();
  });

  it('nobody joins once the notary has verified the parties; a failed proof or chain call leaves the seat open', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    ctx.zkp.verifyAgeProof.mockResolvedValueOnce({ valid: false, error: 'Invalid proof' });
    await expect(join(ctx, opened.id, bob)).rejects.toThrow(/Invalid age proof/);
    ctx.chain.joinCase.mockRejectedValueOnce({ message: 'x', revert: { name: 'SamePersonAlreadyInThisCase' } });
    await expect(join(ctx, opened.id, bob)).rejects.toThrow(/same person already in this case/);
    expect(ctx.parties.rows[1].status).toBe(PartyStatus.INVITED);

    await join(ctx, opened.id, bob);
    await ctx.svc.recordVideoSession(opened.id, notary);
    await expect(join(ctx, opened.id, bob)).rejects.toThrow(/Nobody can join/);
  });

  it('the public invitation shows the seats but no identities', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    const inv: any = await ctx.svc.invitation(opened.id);
    expect(inv.seats).toEqual([
      { position: 0, role: 'PRINCIPAL', address: alice.address.toLowerCase(), status: 'JOINED' },
      { position: 1, role: 'AGENT', address: bob.address.toLowerCase(), status: 'INVITED' },
    ]);
    expect(JSON.stringify(inv)).not.toMatch(/did:key|commitment|zkp/i);
  });
});

describe('the notary verifies every party', () => {
  it('needs every invited party to have joined, then seals one session per party and records ONE hash over all of them', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    await expect(ctx.svc.recordVideoSession(opened.id, notary)).rejects.toThrow(/have not joined/);
    expect(ctx.chain.recordVideoSession).not.toHaveBeenCalled();

    await ctx.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any);
    const res: any = await ctx.svc.recordVideoSession(opened.id, notary);
    expect(ctx.sessions.seal).toHaveBeenCalledTimes(2);
    const rooms = ctx.parties.rows.map((p) => p.videoRoomId);
    expect(ctx.sessions.seal.mock.calls.map((c: any) => c[0])).toEqual(rooms);
    expect(ctx.sessions.seal.mock.calls[1][1]).toMatchObject({ requestId: opened.id, docHash: DOC_HASH, citizenDid: 'did:key:zBob', notaryId: 'notary-1' });
    expect(ctx.chain.recordVideoSession).toHaveBeenCalledWith('7', res.videoSessionHash, 100, 200);
    expect(res.state).toBe(S.VIDEO_VERIFIED);
    expect(ctx.parties.rows.every((p) => p.videoSessionHash)).toBe(true);
  });

  it('a party whose session never happened blocks the step, and nothing moves on-chain', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    await ctx.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any);
    ctx.sessions.seal.mockRejectedValueOnce(new Error('No video session took place in this room'));
    await expect(ctx.svc.recordVideoSession(opened.id, notary)).rejects.toThrow(/No video session/);
    expect(ctx.chain.recordVideoSession).not.toHaveBeenCalled();
    expect(ctx.cases.rows[0].state).toBe(S.INITIATED);
  });
});

describe('parties sign the document', () => {
  it('signing is closed until the parties are verified and the document is stored', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    const room = (a: string) => ctx.parties.rows.find((p) => p.address === a).videoRoomId;
    const a = asParty(opened, alice, room);
    await expect(ctx.svc.submitPartySignature(opened.id, '0x' + '11'.repeat(65), a)).rejects.toThrow(/after the notary has verified/);
  });

  it('exposes the exact EIP-712 message and whose turn it is (principal first)', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    const first: any = await ctx.svc.signingInfo(id, a);
    const second: any = await ctx.svc.signingInfo(id, b);
    expect(first).toMatchObject({ position: 0, role: 'PRINCIPAL', open: true, yourTurn: true, alreadySigned: false });
    expect(second).toMatchObject({ position: 1, role: 'AGENT', open: true, yourTurn: false });
    expect(first.typedData.message).toEqual({ requestId: '7', partyIndex: 0, docHash: DOC_HASH, profileHash: ctx.cases.rows[0].profileHash });
    expect(first.typedData.domain).toEqual(DOMAIN);
  });

  it('accepts a valid signature, relays it, and moves the turn to the agent', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    const sig = await sign(alice as any, ctx, id, a);
    const res: any = await ctx.svc.submitPartySignature(id, sig, a);
    expect(ctx.chain.submitPartySignature).toHaveBeenCalledWith('7', 0, sig);
    expect(res.signedCount).toBe(1);
    expect(res.parties[0].signed).toBe(true);
    expect((await ctx.svc.signingInfo(id, b) as any).yourTurn).toBe(true);
    await expect(ctx.svc.submitPartySignature(id, sig, a)).rejects.toThrow(/already signed/);
  });

  it('refuses the agent before the principal, a signature from another wallet, and a signature over another seat', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await expect(ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b)).rejects.toThrow(/not your turn/);

    // eve signs the principal's message: it recovers to eve, not to the principal
    const eveSig = await sign(eve as any, ctx, id, a);
    await expect(ctx.svc.submitPartySignature(id, eveSig, a)).rejects.toThrow(/not from your wallet/);
    // the agent's signature, presented as the principal's
    const bobOnHisSeat = await sign(bob as any, ctx, id, b);
    await expect(ctx.svc.submitPartySignature(id, bobOnHisSeat, a)).rejects.toThrow(/not from your wallet/);
    await expect(ctx.svc.submitPartySignature(id, 'not-a-signature', a)).rejects.toThrow(/Invalid signature/);
    expect(ctx.chain.submitPartySignature).not.toHaveBeenCalled();
  });

  it('only a party of this case can sign or read the signing message; a token of another case or seat is refused', async () => {
    const ctx = setup();
    const { id, a } = await toSigning(ctx);
    const stranger = { citizen: { requestId: 'other-case', address: alice.address, roomId: 'x' } as any };
    await expect(ctx.svc.signingInfo(id, stranger)).rejects.toThrow(/access/);
    const wrongRoom = { citizen: { ...a.citizen, roomId: 'room-of-someone-else' } };
    await expect(ctx.svc.signingInfo(id, wrongRoom)).rejects.toThrow(/Only a party/);
    await expect(ctx.svc.signingInfo(id, {})).rejects.toThrow(/access/);
  });

  it('a signature the chain rejects is not stored', async () => {
    const ctx = setup();
    const { id, a } = await toSigning(ctx);
    ctx.chain.submitPartySignature.mockRejectedValueOnce({ message: 'x', revert: { name: 'NotThisPartysTurn' } });
    await expect(ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a)).rejects.toThrow(/not this partys turn/);
    expect(ctx.signatures.rows).toHaveLength(0);
  });
});

describe('the notary seals and mints', () => {
  it('cannot seal until every party has signed; then signs over the parties root and the profile hash', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/Not all parties have signed \(0 of 2\)/);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/\(1 of 2\)/);
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b);

    const res: any = await ctx.svc.submitSignature(id, notary);
    const expectedRoot = partiesRoot(ctx.parties.rows.map((p) => ({ address: p.address, role: p.role, commitment: p.commitment })));
    const payload = ctx.pki.signAsNotary.mock.calls[0][1];
    expect(payload).toMatchObject({ requestId: id, docHash: DOC_HASH, citizenDid: 'did:key:zAlice', profileHash: res.profileHash, partiesRoot: expectedRoot });
    expect(ctx.chain.submitCASignature).toHaveBeenCalledWith('7', 'ab'.repeat(64), 'did:notary:1');
    expect(res.state).toBe(S.SIGNED_CA);
    expect(res.partiesRoot).toBe(expectedRoot);
  });

  it('does not store a notary signature that does not validate', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b);
    ctx.pki.validateEnvelope.mockResolvedValueOnce({ valid: false, errors: ['bad'] });
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/Invalid CA Signature/);
    expect(ctx.chain.submitCASignature).not.toHaveBeenCalled();
  });

  it('mints a certificate number from the space shared with the original flow, once, in order', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b);
    await ctx.svc.submitSignature(id, notary);
    const year = new Date().getFullYear();
    ctx.cases.manager.query.mockResolvedValueOnce([{ n: `CC-${year}-000041` }]);
    ctx.chain.getCaseInfo.mockResolvedValueOnce({ partiesRoot: ctx.cases.rows[0].partiesRoot });

    const res: any = await ctx.svc.mintNotarization(id, notary);
    expect(res.state).toBe(S.NOTARIZED_MINTED);
    expect(res.sbtTokenId).toBe('5');
    expect(res.certificateNumber).toBe(`CC-${year}-000042`);
    expect(ctx.cases.manager.query.mock.calls[0][0]).toMatch(/"cases"[\s\S]*"notarization_requests"/);
    await expect(ctx.svc.mintNotarization(id, notary)).rejects.toThrow(/Invalid state/);
  });

  it('records a mismatch between the signed parties root and the one the contract computed', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b);
    await ctx.svc.submitSignature(id, notary);
    ctx.chain.getCaseInfo.mockResolvedValueOnce({ partiesRoot: '0x' + '00'.repeat(32) });
    await ctx.svc.mintNotarization(id, notary);
    expect(ctx.events.rows.some((e) => e.type === 'PARTIES_ROOT_MISMATCH')).toBe(true);
  });

  it('a mint the chain refuses leaves the case sealed so it can be retried', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b);
    await ctx.svc.submitSignature(id, notary);
    ctx.chain.mintNotarization.mockRejectedValueOnce({ message: 'x', revert: { name: 'RequestExpired' } });
    await expect(ctx.svc.mintNotarization(id, notary)).rejects.toThrow(/request expired/);
    expect(ctx.cases.rows[0].state).toBe(S.SIGNED_CA);
    expect(ctx.cases.rows[0].sbtTokenId).toBeUndefined();
  });
});

describe('the document', () => {
  it('stores only the exact file the case was opened for, once, for a party or the notary', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    const room = (x: string) => ctx.parties.rows.find((p) => p.address === x).videoRoomId;
    const a = asParty(opened, alice, room);
    await expect(ctx.svc.storeDocument(opened.id, { buffer: Buffer.from('other') }, a)).rejects.toThrow(/hash mismatch/);
    await expect(ctx.svc.storeDocument(opened.id, { buffer: Buffer.alloc(0) }, a)).rejects.toThrow(/No file/);
    await ctx.svc.storeDocument(opened.id, { buffer: DOC }, a);
    await expect(ctx.svc.storeDocument(opened.id, { buffer: DOC }, a)).rejects.toThrow(/already uploaded/);
    expect((await ctx.svc.readDocument(opened.id, a)).equals(DOC)).toBe(true);
    expect((await ctx.svc.readDocument(opened.id, { notary })).equals(DOC)).toBe(true);
  });

  it('someone with no seat, or a token of another case, cannot read or store it', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    await ctx.svc.storeDocument(opened.id, { buffer: DOC }, { notary });
    await expect(ctx.svc.readDocument(opened.id, {})).rejects.toThrow(/access/);
    await expect(ctx.svc.readDocument(opened.id, { citizen: { requestId: 'other', address: alice.address, roomId: 'r' } as any })).rejects.toThrow(/access/);
    await expect(
      ctx.svc.readDocument(opened.id, { citizen: { requestId: opened.id, address: eve.address, roomId: 'r' } as any }),
    ).rejects.toThrow(/Only a party/);
  });
});

describe('reading a case', () => {
  it('a party sees the case without proofs or commitments; a notary also sees commitments; a room maps to its seat', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    const room = ctx.parties.rows[0].videoRoomId;
    const a = { citizen: { requestId: opened.id, address: alice.address.toLowerCase(), roomId: room } as any };

    const mine: any = await ctx.svc.getCase(opened.id, a);
    expect(JSON.stringify(mine)).not.toMatch(/zkpProofJson|publicSignals|commitment/);
    const notaryView: any = await ctx.svc.getCase(opened.id, { notary });
    expect(notaryView.parties[0].commitment).toBeDefined();
    expect(notaryView.parties[0].zkpProofJson).toBeUndefined();

    const byRoom: any = await ctx.svc.getByRoom(room, a);
    expect(byRoom.room).toEqual({ position: 0, role: 'PRINCIPAL' });
    await expect(ctx.svc.getByRoom('missing', a)).rejects.toThrow(/No case/);
    await expect(ctx.svc.getByRoom(ctx.parties.rows[1].videoRoomId, a)).rejects.toThrow(/another party/);
    await expect(ctx.svc.getCase(opened.id, undefined)).rejects.toThrow(/access/);
  });
});

describe('the photo of each signer (Điều 46 NĐ104)', () => {
  it('a party cannot sign without their photo, and signs once it is taken', async () => {
    const ctx = setup();
    const { id, a } = await toSigning(ctx);
    const info = await ctx.svc.signingInfo(id, a);
    const { domain, types, message } = info.typedData;
    const sig = await (alice as any).signTypedData(domain, types, message);
    await expect(ctx.svc.submitPartySignature(id, sig, a)).rejects.toThrow(/photo of yourself/);
    expect(ctx.chain.submitPartySignature).not.toHaveBeenCalled();
    expect((await ctx.svc.signingInfo(id, a) as any).photoTaken).toBe(false);

    await ctx.svc.addSigningPhoto(id, { buffer: PNG }, a);
    expect((await ctx.svc.signingInfo(id, a) as any).photoTaken).toBe(true);
    await ctx.svc.submitPartySignature(id, sig, a);
  });

  it('accepts only real JPEG or PNG images of a sane size, whatever the client says', async () => {
    const ctx = setup();
    const { id, a } = await toSigning(ctx);
    await expect(ctx.svc.addSigningPhoto(id, { buffer: Buffer.from('<html>not an image</html>') }, a)).rejects.toThrow(/JPEG or PNG/);
    await expect(ctx.svc.addSigningPhoto(id, { buffer: Buffer.alloc(0) }, a)).rejects.toThrow(/No photo/);
    await expect(ctx.svc.addSigningPhoto(id, { buffer: Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]) }, a)).rejects.toThrow(/too large/);
    const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('jfif')]);
    await ctx.svc.addSigningPhoto(id, { buffer: jpeg }, a);
    expect(ctx.evidenceRepo.rows[0].mime).toBe('image/jpeg');
  });

  it('can be retaken until the party signs, then it is frozen', async () => {
    const ctx = setup();
    const { id, a } = await toSigning(ctx);
    await ctx.svc.addSigningPhoto(id, { buffer: PNG }, a);
    await ctx.svc.addSigningPhoto(id, { buffer: Buffer.concat([PNG, Buffer.from('2')]) }, a);
    expect(ctx.evidenceRepo.rows).toHaveLength(1);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
    await expect(ctx.svc.addSigningPhoto(id, { buffer: PNG }, a)).rejects.toThrow(/signed already/);
  });

  it('the notary sees every photo, a party only their own, a stranger none; the stored photo is the one that was sent', async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await ctx.svc.addSigningPhoto(id, { buffer: PNG }, a);
    const seen = await ctx.svc.readSigningPhoto(id, 0, { notary });
    expect(seen.mime).toBe('image/png');
    expect(seen.bytes.equals(PNG)).toBe(true);
    await expect(ctx.svc.readSigningPhoto(id, 0, b)).rejects.toThrow(/only see your own/);
    await expect(ctx.svc.readSigningPhoto(id, 1, b)).rejects.toThrow(/No photo/);
    await expect(ctx.svc.readSigningPhoto(id, 0, {})).rejects.toThrow(/do not have access/);
    expect(((await ctx.svc.getCase(id, { notary })) as any).parties.map((p: any) => p.hasPhoto)).toEqual([true, false]);
  });
});

describe('refusing a case', () => {
  it('needs a real reason, stops every later step, and shows the reason to the parties', async () => {
    const ctx = setup();
    const { id, a } = await toSigning(ctx);
    await expect(ctx.svc.reject(id, 'no', notary)).rejects.toThrow(/at least 10/);
    const res: any = await ctx.svc.reject(id, 'The principal seemed to be under pressure.', notary);
    expect(res.rejected).toBe(true);
    expect((await ctx.svc.getCase(id, a) as any).rejectReason).toMatch(/under pressure/);
    await expect(ctx.svc.reject(id, 'Another reason, as long as needed', notary)).rejects.toThrow(/been refused already/);
    await expect(ctx.svc.addSigningPhoto(id, { buffer: PNG }, a)).rejects.toThrow(/refused this case/);
    await expect(ctx.svc.submitPartySignature(id, '0x' + '11'.repeat(65), a)).rejects.toThrow(/refused this case/);
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/refused this case/);
    await expect(ctx.svc.mintNotarization(id, notary)).rejects.toThrow(/refused this case/);
    expect(ctx.chain.mintNotarization).not.toHaveBeenCalled();
  });

  it('is possible before the video check too, but not once the certificate has been issued', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(createDto() as any);
    await ctx.svc.reject(opened.id, 'The document is not a power of attorney.', notary);
    await expect(ctx.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any)).rejects.toThrow(/refused this case/);

    const other = setup();
    const { id } = await toSigning(other);
    other.cases.rows[0].state = S.NOTARIZED_MINTED;
    await expect(other.svc.reject(id, 'Changed my mind about this one.', notary)).rejects.toThrow(/only be revoked/);
  });
});

describe('both signatures, a time-stamp and delivery', () => {
  const sealed = async () => {
    const ctx = setup();
    const { id, a, b } = await toSigning(ctx);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b);
    const res: any = await ctx.svc.submitSignature(id, notary);
    return { ctx, id, res };
  };

  it('the office seals first, the notary signature commits to that seal, and a trusted time covers the notary signature', async () => {
    const { ctx, res } = await sealed();
    const org = ctx.pki.signAsOrg.mock.calls[0][1];
    expect(org).toMatchObject({ orgDid: 'did:org:notary-1', docHash: DOC_HASH, partiesRoot: res.partiesRoot, profileHash: res.profileHash });
    const notaryPayload = ctx.pki.signAsNotary.mock.calls[0][1];
    expect(notaryPayload.orgSealHash).toBe('0x' + createHash('sha256').update(Buffer.from('cd'.repeat(64), 'hex')).digest('hex'));
    expect(ctx.pki.timestamp).toHaveBeenCalledWith('0x' + createHash('sha256').update(Buffer.from('ab'.repeat(64), 'hex')).digest('hex'));
    expect(res.sealed).toBe(true);
  });

  it('nothing is sent to the chain when the office seal or the time-stamp does not validate', async () => {
    for (const bad of ['validateOrgSeal', 'validateTimestamp'] as const) {
      const ctx = setup();
      const { id, a, b } = await toSigning(ctx);
      await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a);
      await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b);
      ctx.pki[bad].mockResolvedValueOnce({ valid: false, errors: ['bad'] });
      await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(bad === 'validateOrgSeal' ? /Invalid office seal/ : /Invalid time-stamp/);
      expect(ctx.chain.submitCASignature).not.toHaveBeenCalled();
    }
  });

  it('the mint needs both signatures and the time-stamp', async () => {
    const { ctx, id } = await sealed();
    ctx.cases.rows[0].orgSeal = null;
    await expect(ctx.svc.mintNotarization(id, notary)).rejects.toThrow(/both the notary signature and the office seal/);
    expect(ctx.chain.mintNotarization).not.toHaveBeenCalled();
  });

  it('after the mint every party gets the electronic certificate (simulated delivery, one record each)', async () => {
    const { ctx, id } = await sealed();
    ctx.chain.getCaseInfo.mockResolvedValueOnce({ partiesRoot: ctx.cases.rows[0].partiesRoot });
    const minted: any = await ctx.svc.mintNotarization(id, notary);
    const deliveries = ctx.events.rows.filter((e) => e.type === 'CERTIFICATE_DELIVERED').map((e) => JSON.parse(e.payload));
    expect(deliveries.map((d) => d.to).sort()).toEqual([alice.address.toLowerCase(), bob.address.toLowerCase()].sort());
    expect(deliveries[0]).toMatchObject({ certificateNumber: minted.certificateNumber, simulated: true });
    expect(deliveries[0].verifyUrl).toContain(`/verify?q=${minted.certificateNumber}`);
  });

  it('public verification fails a certificate that has only the notary signature', async () => {
    const { ctx, id } = await sealed();
    ctx.chain.getCaseInfo.mockResolvedValueOnce({ partiesRoot: ctx.cases.rows[0].partiesRoot });
    const minted: any = await ctx.svc.mintNotarization(id, notary);
    ctx.chain.isConnected = false;
    const ok: any = await ctx.svc.verify(minted.certificateNumber);
    expect(ok.caValidation.valid).toBe(true);
    expect(ok.caValidation.orgSeal.valid).toBe(true);
    expect(ok.caValidation.timestamp.valid).toBe(true);

    ctx.cases.rows[0].orgSeal = null;
    const only: any = await ctx.svc.verify(minted.certificateNumber);
    expect(only.caValidation.valid).toBe(false);
    expect(only.caValidation.errors.join()).toMatch(/notary signature alone does not make a valid certificate/);

    ctx.cases.rows[0].orgSeal = JSON.stringify({ signature: 'cd'.repeat(64) });
    ctx.cases.rows[0].timestampToken = null;
    const noTime: any = await ctx.svc.verify(minted.certificateNumber);
    expect(noTime.caValidation.valid).toBe(false);
    expect(noTime.caValidation.errors.join()).toMatch(/time-stamp is missing/);
  });
});

// ---- phase 3: an asset, outside checks, pages signed one by one -------------------------------------------------

import { PDFDocument } from 'pdf-lib';
import { pageHashesOf } from './case-pages';

const makePdf = async (pages: number) => {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) d.addPage().drawText(`page ${i + 1}`);
  return Buffer.from(await d.save());
};

describe('the asset of a sale and the outside checks', () => {
  const SALE_DOC = Buffer.from('%PDF-1.4 not a real pdf');
  const saleDto = (over: any = {}) => createDto({
    profileId: 'REAL_ESTATE_SALE',
    docHash: '0x' + createHash('sha256').update(SALE_DOC).digest('hex'),
    docName: 'sale.pdf',
    assetRef: 'bd100001',
    parties: [{ role: 'SELLER', address: alice.address }, { role: 'BUYER', address: bob.address }],
    ...over,
  });
  const lookupAs = (ctx: ReturnType<typeof setup>, rec: any) =>
    ctx.registry.lookup.mockImplementation((key: string) => ({ found: !!rec, record: rec && { key, description: 'd', ownerDids: [], ...rec }, source: 'SIMULATED_REGISTRY', checkedAt: 'now' }));

  it('names and normalizes the asset, passes its hash to the chain, and keeps the check', async () => {
    const ctx = setup();
    const res: any = await ctx.svc.createCase(saleDto() as any);
    expect(ctx.registry.lookup).toHaveBeenCalledWith('LAND:BD100001');
    expect(ctx.chain.initiateCase.mock.calls[0][0].assetKey).toBe(require('ethers').id('LAND:BD100001'));
    expect(res.assetRef).toBe('BD100001');
    expect(res.checks.map((c: any) => [c.kind, c.result])).toEqual([['ASSET_REGISTRY', 'CLEAR'], ['ASSET_OWNER', 'OWNER_UNVERIFIED']]);
  });

  it('refuses a missing or odd asset reference, and an asset on a transaction that has none', async () => {
    const ctx = setup();
    await expect(ctx.svc.createCase(saleDto({ assetRef: undefined }) as any)).rejects.toThrow(/Give the asset/);
    await expect(ctx.svc.createCase(saleDto({ assetRef: '<script>' }) as any)).rejects.toThrow(/Give the asset/);
    await expect(ctx.svc.createCase(createDto({ assetRef: 'BD100001' }) as any)).rejects.toThrow(/not about a particular asset/);
    expect(ctx.chain.initiateCase).not.toHaveBeenCalled();
  });

  it.each([
    ['RESTRAINED', /restrained/], ['MORTGAGED', /mortgaged/],
  ])('an asset that is %s cannot be notarized, and nothing reaches the chain', async (status, re) => {
    const ctx = setup();
    lookupAs(ctx, { status, note: 'by the court' });
    await expect(ctx.svc.createCase(saleDto() as any)).rejects.toThrow(re);
    expect(ctx.chain.initiateCase).not.toHaveBeenCalled();
    expect(ctx.cases.rows).toHaveLength(0);
  });

  it('an asset that is not in the registry cannot be notarized', async () => {
    const ctx = setup();
    lookupAs(ctx, null);
    await expect(ctx.svc.createCase(saleDto() as any)).rejects.toThrow(/not in the land registry/);
  });

  it('a seller who is not a recorded owner is refused, at the opening and at the seat', async () => {
    const ctx = setup();
    lookupAs(ctx, { status: 'CLEAR', ownerDids: ['did:key:zSomeoneElse'] });
    await expect(ctx.svc.createCase(saleDto() as any)).rejects.toThrow(/not a recorded owner/);

    const joint = setup();
    lookupAs(joint, { status: 'CLEAR', ownerDids: ['did:key:zAlice', 'did:key:zBob'] });
    const opened = await joint.svc.createCase(saleDto({ parties: [{ role: 'SELLER', address: alice.address }, { role: 'SELLER', address: eve.address }, { role: 'BUYER', address: bob.address }] }) as any);
    await expect(joint.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zEve', vc: { credentialSubject: { id: 'did:key:zEve' } } }), citizenAddress: eve.address } as any)).rejects.toThrow(/not a recorded owner/);
    expect(joint.chain.joinCase).not.toHaveBeenCalled();
    // a buyer is not checked as an owner
    await joint.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBuyer', vc: { credentialSubject: { id: 'did:key:zBuyer' } } }), citizenAddress: bob.address } as any);
  });

  it('a second case about the same asset is refused whatever its document, until the first one ends', async () => {
    const ctx = setup();
    await ctx.svc.createCase(saleDto() as any);
    await expect(ctx.svc.createCase(saleDto({ docHash: '0x' + '77'.repeat(32) }) as any)).rejects.toThrow(/asset already has an active/);
    ctx.cases.rows[0].state = S.REVOKED;
    await ctx.svc.createCase(saleDto({ docHash: '0x' + '77'.repeat(32) }) as any);
  });

  it('the contract is the last word: its refusal of a locked asset becomes a 409', async () => {
    const ctx = setup();
    ctx.chain.initiateCase.mockRejectedValueOnce({ message: 'x', revert: { name: 'AssetAlreadyInUse' } });
    await expect(ctx.svc.createCase(saleDto() as any)).rejects.toThrow(/asset already has an active/);
    expect(ctx.cases.rows).toHaveLength(0);
  });

  const toSale = async (ctx: ReturnType<typeof setup>, pdf: Buffer, over: any = {}) => {
    const dto = saleDto({ docHash: '0x' + createHash('sha256').update(pdf).digest('hex'), ...over });
    const opened = await ctx.svc.createCase(dto as any);
    const room = (a: string) => ctx.parties.rows.find((p) => p.address === a).videoRoomId;
    await ctx.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any);
    await ctx.svc.recordVideoSession(opened.id, notary);
    const a = asParty(opened, alice, room);
    const b = asParty(opened, bob, room);
    return { id: opened.id, a, b };
  };
  const pagesSig = async (w: HDNodeWallet, ctx: ReturnType<typeof setup>, id: string, actor: any) => {
    const t = ((await ctx.svc.signingInfo(id, actor)) as any).pagesTypedData;
    return w.signTypedData(t.domain, t.types, t.message);
  };

  it('the registry is asked again before the seal: a restraint that arrived meanwhile blocks the notary', async () => {
    const ctx = setup();
    const pdf = await makePdf(2);
    const { id, a, b } = await toSale(ctx, pdf);
    await ctx.svc.storeDocument(id, { buffer: pdf }, a);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a, await pagesSig(alice as any, ctx, id, a));
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b, await pagesSig(bob as any, ctx, id, b));
    lookupAs(ctx, { status: 'RESTRAINED', note: 'enforcement' });
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/restrained/);
    expect(ctx.chain.submitCASignature).not.toHaveBeenCalled();
    expect(ctx.checksRepo.rows.some((r) => r.result === 'RESTRAINED' && r.by === 'notary:notary-1')).toBe(true);
    lookupAs(ctx, { status: 'CLEAR' });
    await ctx.svc.submitSignature(id, notary);
  });

  it('a co-owner left out of the sellers blocks the seal', async () => {
    const ctx = setup();
    const pdf = await makePdf(1);
    const { id, a, b } = await toSale(ctx, pdf);
    await ctx.svc.storeDocument(id, { buffer: pdf }, a);
    await ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a, await pagesSig(alice as any, ctx, id, a));
    await ctx.svc.submitPartySignature(id, await sign(bob as any, ctx, id, b), b, await pagesSig(bob as any, ctx, id, b));
    lookupAs(ctx, { status: 'CLEAR', ownerDids: ['did:key:zAlice', 'did:key:zTheSpouse'] });
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/1 recorded owner\(s\).*all co-owners/);
  });

  it('pages: stored as hashes, one signature over the list per party, required and checked', async () => {
    const ctx = setup();
    const pdf = await makePdf(3);
    const { id, a, b } = await toSale(ctx, pdf);
    await expect(ctx.svc.storeDocument(id, { buffer: Buffer.from('not a pdf at all') }, a)).rejects.toThrow(/hash mismatch/);
    const stored: any = await ctx.svc.storeDocument(id, { buffer: pdf }, a);
    expect(stored.pageCount).toBe(3);
    expect(JSON.parse(ctx.cases.rows[0].pageHashes)).toEqual(await pageHashesOf(pdf));

    const info: any = await ctx.svc.signingInfo(id, a);
    expect(info.pages.count).toBe(3);
    expect(info.pagesTypedData.message.pageHashes).toEqual(info.pages.hashes);

    const sig = await sign(alice as any, ctx, id, a);
    await expect(ctx.svc.submitPartySignature(id, sig, a)).rejects.toThrow(/Acknowledge every page/);
    await expect(ctx.svc.submitPartySignature(id, sig, a, await pagesSig(bob as any, ctx, id, a))).rejects.toThrow(/page acknowledgement is not from your wallet/);
    expect(ctx.chain.submitPartySignature).not.toHaveBeenCalled();
    await ctx.svc.submitPartySignature(id, sig, a, await pagesSig(alice as any, ctx, id, a));
    expect(ctx.signatures.rows[0].pagesSignature).toMatch(/^0x/);
  });

  it('a page signature over other pages does not count', async () => {
    const ctx = setup();
    const pdf = await makePdf(2);
    const { id, a } = await toSale(ctx, pdf);
    await ctx.svc.storeDocument(id, { buffer: pdf }, a);
    const t = ((await ctx.svc.signingInfo(id, a)) as any).pagesTypedData;
    const other = await (alice as any).signTypedData(t.domain, t.types, { ...t.message, pageHashes: [t.message.pageHashes[0]] });
    await expect(ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a, other)).rejects.toThrow(/page acknowledgement is not from your wallet/);
  });

  it('a document that cannot be split into pages is refused for page-by-page profiles', async () => {
    const ctx = setup();
    const txt = Buffer.from('plain text contract');
    const { id, a } = await toSale(ctx, txt);
    await expect(ctx.svc.storeDocument(id, { buffer: txt }, a)).rejects.toThrow(/PDF or an image|valid PDF/);
    expect(ctx.cases.rows[0].ipfsCid).toBeFalsy();
  });

  it('the notary can ask the registry again by hand, and every answer is kept', async () => {
    const ctx = setup();
    const { id } = await toSale(ctx, await makePdf(1));
    const before = ctx.checksRepo.rows.length;
    const r: any = await ctx.svc.runChecks(id, notary);
    expect(r.ok).toBe(true);
    expect(ctx.checksRepo.rows.length).toBeGreaterThan(before);
    const other = setup();
    const poaCase = await other.svc.createCase(createDto() as any);
    await expect(other.svc.runChecks(poaCase.id, notary)).rejects.toThrow(/no asset to check/);
  });
});

describe('refusing frees the locks', () => {
  it('when the relayer can revoke, the document and the asset are released on-chain', async () => {
    const ctx = setup();
    ctx.chain.relayerIsAdmin = jest.fn(async () => true);
    ctx.chain.revokeRequest = jest.fn(async () => 'tx');
    const opened = await ctx.svc.createCase(createDto() as any);
    const res: any = await ctx.svc.reject(opened.id, 'The document is not a power of attorney.', notary);
    expect(ctx.chain.revokeRequest).toHaveBeenCalledWith('7', expect.stringContaining('Refused by the notary'));
    expect(res.state).toBe(S.REVOKED);
    expect(JSON.parse(ctx.events.rows.find((e) => e.type === 'REJECTED').payload).locksReleased).toBe(true);
    await ctx.svc.createCase(createDto() as any); // the same document can be brought again
  });

  it('when it cannot, the case is still refused and the event says the locks stay', async () => {
    const ctx = setup();
    ctx.chain.relayerIsAdmin = jest.fn(async () => false);
    const opened = await ctx.svc.createCase(createDto() as any);
    const res: any = await ctx.svc.reject(opened.id, 'The document is not a power of attorney.', notary);
    expect(res.rejected).toBe(true);
    expect(res.state).toBe(S.INITIATED);
    expect(JSON.parse(ctx.events.rows.find((e) => e.type === 'REJECTED').payload).locksReleased).toBe(false);
  });
});

describe('a will: channel, witness, urgent period, notary statements, sealed record', () => {
  const WILL_DOC = Buffer.from('my will');
  const willDto = (over: any = {}) => createDto({
    profileId: 'WILL',
    docHash: '0x' + createHash('sha256').update(WILL_DOC).digest('hex'),
    docName: 'will.pdf',
    parties: [{ role: 'TESTATOR', address: alice.address }],
    ...over,
  });
  const attest = (ctx: ReturnType<typeof setup>, id: string, kind: string, passed = true, note?: string) => ctx.svc.attest(id, kind, passed, note, notary);

  /** The will opened, the video sealed, the document stored, the testator has signed. */
  async function signedWill(ctx: ReturnType<typeof setup>) {
    const opened = await ctx.svc.createCase(willDto() as any);
    const room = (a: string) => ctx.parties.rows.find((p) => p.address === a).videoRoomId;
    const a = asParty(opened, alice, room);
    await ctx.svc.recordVideoSession(opened.id, notary);
    await ctx.svc.storeDocument(opened.id, { buffer: WILL_DOC }, a);
    await ctx.svc.submitPartySignature(opened.id, await sign(alice as any, ctx, opened.id, a), a);
    return opened.id;
  }

  it('is refused over the remote channel before anything reaches the chain, and runs in person or direct', async () => {
    const ctx = setup();
    await expect(ctx.svc.createCase(willDto({ channel: 'E_REMOTE' }) as any)).rejects.toThrow(/cannot be notarized over the channel E_REMOTE/);
    expect(ctx.chain.initiateCase).not.toHaveBeenCalled();
    const res: any = await ctx.svc.createCase(willDto({ channel: 'IN_PERSON' }) as any);
    expect(res.channel).toBe('IN_PERSON');
    expect(ctx.chain.initiateCase.mock.calls[0][0].channel).toBe(0);
    const direct = setup();
    await direct.svc.createCase(willDto() as any);
    expect(direct.chain.initiateCase.mock.calls[0][0].channel).toBe(1); // the default is direct electronic
  });

  it('a sale is refused remotely too, a power of attorney may be remote', async () => {
    const ctx = setup();
    await expect(ctx.svc.createCase(createDto({ profileId: 'REAL_ESTATE_SALE', assetRef: 'BD100001', parties: [{ role: 'SELLER', address: alice.address }, { role: 'BUYER', address: bob.address }], channel: 'E_REMOTE' }) as any)).rejects.toThrow(/channel E_REMOTE/);
    await ctx.svc.createCase(createDto({ channel: 'E_REMOTE' }) as any);
    expect(ctx.chain.initiateCase.mock.calls[0][0].channel).toBe(2);
  });

  it('a witness is required only when asked for, and then must be among the parties', async () => {
    const ctx = setup();
    await expect(ctx.svc.createCase(willDto({ needsWitness: true }) as any)).rejects.toThrow(/witness is required/);
    expect(ctx.chain.initiateCase).not.toHaveBeenCalled();
    const res: any = await ctx.svc.createCase(willDto({ needsWitness: true, parties: [{ role: 'TESTATOR', address: alice.address }, { role: 'WITNESS', address: bob.address }] }) as any);
    expect(res.needsWitness).toBe(true);
    // a transaction with no witness role cannot ask for one
    await expect(ctx.svc.createCase(createDto({ needsWitness: true }) as any)).rejects.toThrow(/witness is required/);
  });

  it('an urgent will is valid for the urgent period only; others cannot be urgent', async () => {
    const ctx = setup();
    const res: any = await ctx.svc.createCase(willDto({ urgent: true }) as any);
    const days = (new Date(res.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(89.9);
    expect(days).toBeLessThan(90.1);
    expect(ctx.chain.initiateCase.mock.calls[0][0].expiresAt).toBeGreaterThan(0);
    await expect(ctx.svc.createCase(willDto({ urgent: true, expiresAt: new Date(Date.now() + 1e9).toISOString(), docHash: '0x' + '55'.repeat(32) }) as any)).rejects.toThrow(/fixed validity/);
    await expect(ctx.svc.createCase(createDto({ urgent: true }) as any)).rejects.toThrow(/no urgent procedure/);
    const plain: any = await setup().svc.createCase(willDto() as any);
    expect(plain.expiresAt).toBeNull();
  });

  it('the notary cannot seal until both statements are recorded as passed', async () => {
    const ctx = setup();
    const id = await signedWill(ctx);
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/not yet stated: CAPACITY, FREE_WILL/);
    await attest(ctx, id, 'CAPACITY');
    await expect(ctx.svc.submitSignature(id, notary)).rejects.toThrow(/not yet stated: FREE_WILL/);
    await attest(ctx, id, 'FREE_WILL');
    const res: any = await ctx.svc.submitSignature(id, notary);
    expect(res.state).toBe(S.SIGNED_CA);
    expect(res.checks.filter((c: any) => c.source === 'NOTARY').map((c: any) => [c.kind, c.result])).toEqual([['CAPACITY', 'PASS'], ['FREE_WILL', 'PASS']]);
  });

  it('a "no" refuses the case with the reason, which needs words; the case takes no more steps', async () => {
    const ctx = setup();
    const opened = await ctx.svc.createCase(willDto() as any);
    await expect(attest(ctx, opened.id, 'FREE_WILL', false)).rejects.toThrow(/Give the reason/);
    const res: any = await attest(ctx, opened.id, 'FREE_WILL', false, 'A relative stood over the testator and answered for them.');
    expect(res.rejected).toBe(true);
    expect(res.rejectReason).toMatch(/FREE_WILL not satisfied: A relative/);
    expect(ctx.checksRepo.rows.some((r) => r.kind === 'FREE_WILL' && r.result === 'FAIL')).toBe(true);
    await expect(attest(ctx, opened.id, 'CAPACITY')).rejects.toThrow(/refused this case/);
  });

  it('only the statements of the profile can be recorded, and not after sealing', async () => {
    const ctx = setup();
    await expect(attest(ctx, (await ctx.svc.createCase(createDto() as any)).id, 'CAPACITY')).rejects.toThrow(/does not ask for CAPACITY/);
    const will = setup();
    const id = await signedWill(will);
    await expect(attest(will, id, 'SOMETHING')).rejects.toThrow(/does not ask for SOMETHING/);
    await attest(will, id, 'CAPACITY');
    await attest(will, id, 'FREE_WILL');
    await will.svc.submitSignature(id, notary);
    await expect(attest(will, id, 'CAPACITY')).rejects.toThrow(/too late/);
  });

  it('the public verification of a sealed record shows no type, no person, no document, no party list', async () => {
    const ctx = setup();
    ctx.chain.getSBTRecord = jest.fn(async () => ({ docHash: willDto().docHash, notarySignature: '0x' + 'ab'.repeat(64), documentType: 'SEALED', citizenDid: '', status: 'ACTIVE', ipfsCid: 'bafy' }));
    ctx.chain.isValid = jest.fn(async () => true);
    const id = await signedWill(ctx);
    await attest(ctx, id, 'CAPACITY');
    await attest(ctx, id, 'FREE_WILL');
    await ctx.svc.submitSignature(id, notary);
    const row = ctx.cases.rows.find((c) => c.id === id);
    row.certificateNumber = 'CC-2026-000001';
    row.sbtTokenId = '5';
    row.state = S.NOTARIZED_MINTED;
    const out: any = await ctx.svc.verify('CC-2026-000001');
    expect(out.record.documentType).toBe('SEALED');
    expect(out.record.citizenDid).toBeNull();
    expect(out.record.ipfsCid).toBeNull();
    expect(out.videoSession).toBeNull();
    expect(out.case.sealed).toBe(true);
    expect(out.case.profileId).toBeNull();
    expect(out.case.parties).toEqual([]);
    expect(JSON.stringify(out)).not.toMatch(/did:key:zAlice/);
  });
});

describe('inheritance: public notice, commune, complaints, heirs', () => {
  let INH_DOC: Buffer; // a real one-page PDF: the profile signs page by page
  beforeAll(async () => {
    const { PDFDocument } = require('pdf-lib');
    const d = await PDFDocument.create();
    d.addPage().drawText('division of the estate');
    INH_DOC = Buffer.from(await d.save());
  });
  const DAY = 86_400;
  const inhDto = (over: any = {}) => createDto({
    profileId: 'INHERITANCE_DIVISION',
    docHash: '0x' + createHash('sha256').update(INH_DOC).digest('hex'),
    docName: 'division.pdf',
    assetRef: 'ct100001',
    parties: [{ role: 'HEIR', address: alice.address }, { role: 'HEIR', address: bob.address }],
    ...over,
  });
  const lookupAs = (ctx: ReturnType<typeof setup>, rec: any) =>
    ctx.registry.lookup.mockImplementation((key: string) => ({ found: !!rec, record: rec && { key, description: 'd', ownerDids: [], ...rec }, source: 'SIMULATED_REGISTRY', checkedAt: 'now' }));
  const clock = (ctx: ReturnType<typeof setup>, atSeconds: { now: number }) => ctx.chain.now.mockImplementation(async () => atSeconds.now);

  /** An open case whose notice ends at `end` (chain seconds); both heirs joined, video sealed, document stored. */
  async function ready(ctx: ReturnType<typeof setup>, end: number) {
    ctx.chain.getCaseInfo.mockResolvedValue({ partiesRoot: '', noticeEnd: end });
    const opened: any = await ctx.svc.createCase(inhDto() as any);
    const room = (a: string) => ctx.parties.rows.find((p) => p.address === a).videoRoomId;
    await ctx.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any);
    await ctx.svc.recordVideoSession(opened.id, notary);
    await ctx.svc.storeDocument(opened.id, { buffer: INH_DOC }, asParty(opened, alice, room));
    return { id: opened.id, a: asParty(opened, alice, room) };
  }
  const trySign = async (ctx: ReturnType<typeof setup>, id: string, a: any) => ctx.svc.submitPartySignature(id, await sign(alice as any, ctx, id, a), a).then(() => 'signed', (e: any) => String(e.message));

  it('takes the end of the notice from the contract, and runs the heirs through the registry like owners', async () => {
    const ctx = setup();
    const end = Math.floor(Date.now() / 1000) + 15 * DAY;
    ctx.chain.getCaseInfo.mockResolvedValue({ partiesRoot: '', noticeEnd: end });
    const res: any = await ctx.svc.createCase(inhDto() as any);
    expect(new Date(res.noticeEndsAt).getTime()).toBe(end * 1000);
    expect(ctx.registry.lookup).toHaveBeenCalledWith('ESTATE:CT100001');
    expect(res.notice.confirmedAt).toBeFalsy();
  });

  it('refuses an unknown death certificate, an estate in dispute, and a heir who is not recorded or left out', async () => {
    const a = setup();
    lookupAs(a, null);
    await expect(a.svc.createCase(inhDto() as any)).rejects.toThrow(/death certificate is not in the/);
    const b = setup();
    lookupAs(b, { status: 'RESTRAINED', note: 'court' });
    await expect(b.svc.createCase(inhDto() as any)).rejects.toThrow(/restrained/);
    const c = setup();
    lookupAs(c, { status: 'CLEAR', ownerDids: ['did:key:zSomeoneElse'] });
    await expect(c.svc.createCase(inhDto() as any)).rejects.toThrow(/not a recorded heir/);
    const d = setup();
    lookupAs(d, { status: 'CLEAR', ownerDids: ['did:key:zAlice', 'did:key:zBob', 'did:key:zCarol'] });
    const opened: any = await d.svc.createCase(inhDto() as any);
    d.chain.getCaseInfo.mockResolvedValue({ partiesRoot: '', noticeEnd: 0 });
    await expect(d.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any).then(() => d.svc.runChecks(opened.id, notary))).resolves.toMatchObject({ ok: false });
  });

  it('the commune key is needed; confirming twice is refused', async () => {
    const ctx = setup();
    const { id } = await ready(ctx, 0);
    await expect(ctx.svc.confirmNotice(id, 'wrong', 'board')).rejects.toThrow(/key is wrong/);
    const res: any = await ctx.svc.confirmNotice(id, 'commune-demo', 'The commune board');
    expect(res.location).toBe('The commune board');
    expect(res.confirmedAt).toBeTruthy();
    await expect(ctx.svc.confirmNotice(id, 'commune-demo', 'again')).rejects.toThrow(/already/);
  });

  it('nobody signs before the commune confirms and the period is over; then signing is open', async () => {
    const ctx = setup();
    const t = { now: 1_000_000 };
    clock(ctx, t);
    const { id, a } = await ready(ctx, t.now + 15 * DAY);
    expect(await trySign(ctx, id, a)).toMatch(/not been confirmed by the commune/);
    await ctx.svc.confirmNotice(id, 'commune-demo', 'board');
    expect(await trySign(ctx, id, a)).toMatch(/notice period runs until/);
    t.now += 15 * DAY - 1;
    expect(await trySign(ctx, id, a)).toMatch(/notice period runs until/);
    t.now += 2;
    expect(await trySign(ctx, id, a)).not.toMatch(/notice|commune|hold/); // it goes on to the page acknowledgements
  });

  it('a complaint holds the case until the notary decides it; "dismissed" lets it go on, "upheld" refuses the case', async () => {
    const ctx = setup();
    const t = { now: 1_000_000 };
    clock(ctx, t);
    const { id, a } = await ready(ctx, t.now - 1);
    await ctx.svc.confirmNotice(id, 'commune-demo', 'board');
    const filed: any = await ctx.svc.complain(id, 'My brother is also an heir and was not told.', 'phone 0900');
    expect(await trySign(ctx, id, a)).toMatch(/on hold: 1 complaint/);
    const pub: any = await ctx.svc.publicNotice(id);
    expect(pub.onHold).toBe(true);
    expect(JSON.stringify(pub)).not.toMatch(/did:key|0x[0-9a-f]{40}|brother|0900/);
    await expect(ctx.svc.resolveComplaint(id, 'nope', 'DISMISSED', 'no grounds at all', notary)).rejects.toThrow(/not found/);
    await ctx.svc.resolveComplaint(id, filed.id, 'DISMISSED', 'He was informed in writing already.', notary);
    await expect(ctx.svc.resolveComplaint(id, filed.id, 'DISMISSED', 'again please', notary)).rejects.toThrow(/decided already/);
    expect(await trySign(ctx, id, a)).not.toMatch(/hold/);

    const second = setup();
    clock(second, t);
    const r = await ready(second, t.now - 1);
    const f2: any = await second.svc.complain(r.id, 'An heir was left out of this division.');
    const out: any = await second.svc.resolveComplaint(r.id, f2.id, 'UPHELD', 'An heir was indeed left out.', notary);
    expect(out.rejected).toBe(true);
    expect(out.rejectReason).toMatch(/complaint against the notice was upheld/);
    await expect(second.svc.complain(r.id, 'one more complaint here')).rejects.toThrow(/refused this case/);
  });

  it('the notary sees what a complaint says; a party sees only that there is one', async () => {
    const ctx = setup();
    const { id, a } = await ready(ctx, 0);
    await ctx.svc.complain(id, 'A relative was left out of the list.', 'phone 0900');
    const forNotary: any = await ctx.svc.getCase(id, { notary });
    const forParty: any = await ctx.svc.getCase(id, a);
    expect(forNotary.notice.complaints[0].text).toMatch(/relative/);
    expect(forParty.notice.complaints[0].text).toBeUndefined();
    expect(forParty.notice.blocked).toMatch(/on hold/);
  });

  it('a transaction with no notice has no complaints, no commune, no public notice', async () => {
    const ctx = setup();
    const opened: any = await ctx.svc.createCase(createDto() as any);
    await expect(ctx.svc.complain(opened.id, 'a complaint about nothing')).rejects.toThrow(/no public notice/);
    await expect(ctx.svc.confirmNotice(opened.id, 'commune-demo', 'board')).rejects.toThrow(/no public notice/);
    await expect(ctx.svc.publicNotice(opened.id)).rejects.toThrow(/no public notice/);
  });
});

describe('the life of an issued certificate: amend, cancel, correct, copy, court', () => {
  const docOf = (tag: string) => Buffer.from(`power of attorney ${tag}`);
  const hashOf = (b: Buffer) => '0x' + createHash('sha256').update(b).digest('hex');

  /** A POA taken all the way to the mint. `over` is merged into the case (amendsCaseId, amendKind, parties...). */
  async function mint(ctx: ReturnType<typeof setup>, tag: string, over: any = {}) {
    const doc = docOf(tag);
    const opened: any = await ctx.svc.createCase(createDto({ docHash: hashOf(doc), docName: `${tag}.pdf`, ...over }) as any);
    const room = (a: string) => ctx.parties.rows.find((p) => p.caseId === opened.id && p.address === a).videoRoomId;
    const a = asParty(opened, alice, room);
    const b = asParty(opened, bob, room);
    await ctx.svc.joinCase(opened.id, { ...evidence({ citizenDid: 'did:key:zBob', vc: { credentialSubject: { id: 'did:key:zBob' } } }), citizenAddress: bob.address } as any);
    await ctx.svc.recordVideoSession(opened.id, notary);
    await ctx.svc.storeDocument(opened.id, { buffer: doc }, a);
    await ctx.svc.submitPartySignature(opened.id, await sign(alice as any, ctx, opened.id, a), a);
    await ctx.svc.submitPartySignature(opened.id, await sign(bob as any, ctx, opened.id, b), b);
    await ctx.svc.submitSignature(opened.id, notary);
    const minted: any = await ctx.svc.mintNotarization(opened.id, notary);
    return { id: opened.id as string, minted, a, b };
  }
  const withAdmin = (ctx: ReturnType<typeof setup>) => {
    // the fake repository has no sequence: hand out distinct numbers
    let last = 0;
    ctx.cases.manager.query = jest.fn(async () => [{ n: last ? `CC-${new Date().getFullYear()}-${String(last).padStart(6, '0')}` : null }].map((r) => (last++, r)));
    ctx.chain.relayerIsAdmin = jest.fn(async () => true);
    ctx.chain.revokeRequest = jest.fn(async () => 'tx');
    ctx.chain.isValid = jest.fn(async () => true);
  };
  const verifyOf = async (ctx: ReturnType<typeof setup>, id: string) => {
    const row = ctx.cases.rows.find((c) => c.id === id);
    ctx.chain.getSBTRecord = jest.fn(async () => ({ docHash: row.docHash, notarySignature: '0x' + 'ab'.repeat(64), documentType: 'POWER_OF_ATTORNEY', status: 'ACTIVE' }));
    return ctx.svc.verify(row.certificateNumber) as Promise<any>;
  };

  it('an amendment is a new case that needs everyone who signed; the original is untouched', async () => {
    const ctx = setup();
    withAdmin(ctx);
    const orig = await mint(ctx, 'original');
    await expect(ctx.svc.createCase(createDto({ docHash: hashOf(docOf('a1')), amendsCaseId: orig.id }) as any)).rejects.toThrow(/Give both/);
    await expect(ctx.svc.createCase(createDto({ docHash: hashOf(docOf('a2')), amendsCaseId: orig.id, amendKind: 'AMEND', parties: [{ role: 'PRINCIPAL', address: alice.address }, { role: 'AGENT', address: eve.address }] }) as any)).rejects.toThrow(/Everyone who signed the original must agree: 1/);
    await expect(ctx.svc.createCase(createDto({ docHash: hashOf(docOf('a3')), amendsCaseId: '0'.repeat(8) + '-0000-0000-0000-' + '0'.repeat(12), amendKind: 'AMEND' }) as any)).rejects.toThrow(/not found/);
    const amend: any = await ctx.svc.createCase(createDto({ docHash: hashOf(docOf('a4')), amendsCaseId: orig.id, amendKind: 'AMEND' }) as any);
    expect(amend.amendsCaseId).toBe(orig.id);
    expect(amend.assetRef).toBeFalsy(); // no second lock, no second registry check
    expect(ctx.cases.rows.find((c) => c.id === orig.id).cancelledAt).toBeFalsy();
  });

  it('only a certificate in force, under the same kind of transaction, can be amended', async () => {
    const ctx = setup();
    const open: any = await ctx.svc.createCase(createDto() as any);
    await expect(ctx.svc.createCase(createDto({ docHash: hashOf(docOf('x')), amendsCaseId: open.id, amendKind: 'AMEND' }) as any)).rejects.toThrow(/in force/);
    const other = setup();
    const orig = await mint(other, 'orig');
    await expect(other.svc.createCase(createDto({ profileId: 'REAL_ESTATE_SALE', assetRef: 'BD100001', docHash: hashOf(docOf('y')), amendsCaseId: orig.id, amendKind: 'AMEND', parties: [{ role: 'SELLER', address: alice.address }, { role: 'BUYER', address: bob.address }] }) as any)).rejects.toThrow(/same kind of transaction/);
  });

  it('a will is amended or cancelled by the testator alone (a witness is not needed)', async () => {
    const ctx = setup();
    const will: any = await ctx.svc.createCase(createDto({ profileId: 'WILL', docHash: hashOf(docOf('will')), parties: [{ role: 'TESTATOR', address: alice.address }, { role: 'WITNESS', address: bob.address }] }) as any);
    const row = ctx.cases.rows.find((c) => c.id === will.id);
    row.state = S.NOTARIZED_MINTED;
    const out: any = await ctx.svc.createCase(createDto({ profileId: 'WILL', docHash: hashOf(docOf('will2')), amendsCaseId: will.id, amendKind: 'CANCEL', parties: [{ role: 'TESTATOR', address: alice.address }] }) as any);
    expect(out.amendKind).toBe('CANCEL');
  });

  it('a cancelling case, once issued, ends the original: flagged, revoked on-chain, shown on both certificates', async () => {
    const ctx = setup();
    withAdmin(ctx);
    const orig = await mint(ctx, 'original');
    const cancel = await mint(ctx, 'cancel', { amendsCaseId: orig.id, amendKind: 'CANCEL' });
    const o = ctx.cases.rows.find((c) => c.id === orig.id);
    expect(o.cancelledByCaseId).toBe(cancel.id);
    expect(ctx.chain.revokeRequest).toHaveBeenCalledWith('7', expect.stringContaining('Cancelled by certificate'));
    const v = await verifyOf(ctx, orig.id);
    expect(v.valid).toBe(false);
    expect(v.case.cancelled.by).toBe(cancel.minted.certificateNumber);
    const vc = await verifyOf(ctx, cancel.id);
    expect(vc.case.amends).toMatchObject({ certificateNumber: o.certificateNumber, kind: 'CANCEL' });
    // an ended certificate takes no amendment, correction or copy
    await expect(ctx.svc.createCase(createDto({ docHash: hashOf(docOf('late')), amendsCaseId: orig.id, amendKind: 'AMEND' }) as any)).rejects.toThrow(/in force/);
    await expect(ctx.svc.addCorrection(orig.id, 'a typo in the name here', notary)).rejects.toThrow(/in force/);
    await expect(ctx.svc.issueCopy(orig.id, { notary }, 'the bank asked for a copy')).rejects.toThrow(/in force/);
  });

  it('an issued amendment is listed with the original; the original stays valid', async () => {
    const ctx = setup();
    withAdmin(ctx);
    const orig = await mint(ctx, 'original');
    const amend = await mint(ctx, 'amend', { amendsCaseId: orig.id, amendKind: 'AMEND' });
    const v = await verifyOf(ctx, orig.id);
    expect(v.valid).toBe(true);
    expect(v.case.amendments).toEqual([{ kind: 'AMEND', certificateNumber: amend.minted.certificateNumber }]);
    expect(ctx.chain.revokeRequest).not.toHaveBeenCalled();
  });

  it('a technical correction is attached and shown, the certificate stays as it was', async () => {
    const ctx = setup();
    withAdmin(ctx);
    const orig = await mint(ctx, 'original');
    await ctx.svc.addCorrection(orig.id, 'The agent surname was misspelt on the cover page.', notary);
    const v = await verifyOf(ctx, orig.id);
    expect(v.valid).toBe(true);
    expect(v.case.corrections.map((c: any) => c.text)).toEqual(['The agent surname was misspelt on the cover page.']);
    expect(v.case.correctionCount).toBe(1);
  });

  it('copies: a party may have them, the notary needs a reason, each is numbered; not while the chain says invalid', async () => {
    const ctx = setup();
    withAdmin(ctx);
    const orig = await mint(ctx, 'original');
    const c1 = await ctx.svc.issueCopy(orig.id, orig.b);
    const certNo = ctx.cases.rows.find((c) => c.id === orig.id).certificateNumber;
    expect(c1.number).toBe(`${certNo}/BS-1`);
    await expect(ctx.svc.issueCopy(orig.id, { notary })).rejects.toThrow(/Say why/);
    const c2 = await ctx.svc.issueCopy(orig.id, { notary }, 'The land office asked for a copy.');
    expect(c2.number).toBe(`${certNo}/BS-2`);
    expect((await verifyOf(ctx, orig.id)).case.copiesIssued).toBe(2);
    ctx.chain.isValid = jest.fn(async () => false);
    await expect(ctx.svc.issueCopy(orig.id, orig.a)).rejects.toThrow(/no longer holds/);
  });

  it('a court decision revokes a certificate; the decision is recorded and shown', async () => {
    const ctx = setup();
    withAdmin(ctx);
    const orig = await mint(ctx, 'original');
    await ctx.svc.courtRevoke(orig.id, 'Decision 12/2026/QD-TA of the district court', 'The power of attorney was obtained by deceit.', notary);
    expect(ctx.chain.revokeRequest).toHaveBeenCalledWith('7', expect.stringContaining('Court decision'));
    const v = await verifyOf(ctx, orig.id);
    expect(v.valid).toBe(false);
    expect(v.case.cancelled.court).toMatch(/12\/2026/);
    await expect(ctx.svc.courtRevoke(orig.id, 'Decision again', 'a second time over', notary)).rejects.toThrow(/in force/);
  });

  it('revocation says plainly when the chain was not told, and can be sent again', async () => {
    const ctx = setup();
    ctx.chain.relayerIsAdmin = jest.fn(async () => false);
    ctx.chain.isRevoked = jest.fn(async () => false);
    ctx.chain.revokeRequest = jest.fn(async () => '0xtx');
    const orig = await mint(ctx, 'original');
    const r: any = await ctx.svc.adminRevoke(orig.id, 'An error was found in the certificate.', notary);
    expect(r.revokedOnChain).toBe(false);
    expect(r.onChainError).toMatch(/administrator role/);
    expect(ctx.chain.revokeRequest).not.toHaveBeenCalled();
    const row = (await ctx.svc.adminList()).find((x: any) => x.id === orig.id)!;
    expect(row.chainOutOfStep).toBe(true);
    await expect(ctx.svc.retryChainRevoke(orig.id, notary)).rejects.toThrow(/administrator role/);
    ctx.chain.relayerIsAdmin = jest.fn(async () => true);
    const again: any = await ctx.svc.retryChainRevoke(orig.id, notary);
    expect(again.revokedOnChain).toBe(true);
    expect(ctx.chain.revokeRequest).toHaveBeenCalledTimes(1);
    ctx.chain.isRevoked = jest.fn(async () => true);
    await expect(ctx.svc.retryChainRevoke(orig.id, notary)).rejects.toThrow(/already holds/);
  });

  it('an administrative revocation is recorded with its reason and ends the certificate', async () => {
    const ctx = setup();
    withAdmin(ctx);
    const orig = await mint(ctx, 'original');
    const r: any = await ctx.svc.adminRevoke(orig.id, 'An error was found in the certificate.', notary);
    expect(r.revokedOnChain).toBe(true);
    expect(ctx.chain.revokeRequest).toHaveBeenCalledWith('7', expect.stringContaining('Administrative revocation'));
    expect((await verifyOf(ctx, orig.id)).valid).toBe(false);
    await expect(ctx.svc.adminRevoke(orig.id, 'again, for no good reason', notary)).rejects.toThrow(/in force/);
  });

  it('a copy of a confidential certificate (a will) is not issued to the notary', async () => {
    const ctx = setup();
    const will: any = await ctx.svc.createCase(createDto({ profileId: 'WILL', docHash: hashOf(docOf('will')), parties: [{ role: 'TESTATOR', address: alice.address }] }) as any);
    ctx.cases.rows.find((c) => c.id === will.id).state = S.NOTARIZED_MINTED;
    ctx.cases.rows.find((c) => c.id === will.id).certificateNumber = 'CC-2026-000009';
    await expect(ctx.svc.issueCopy(will.id, { notary }, 'someone asked for a copy of it')).rejects.toThrow(/confidential/);
  });
});
