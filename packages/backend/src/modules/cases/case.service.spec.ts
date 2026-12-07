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
  const svc = new CaseService(cases as any, parties as any, signatures as any, events as any, chain, sessions, pki, identity, zkp, citizenAuth, auth, storage, profiles, evidenceRepo as any);
  return { svc, cases, parties, signatures, events, evidenceRepo, chain, sessions, pki, identity, zkp, citizenAuth, profiles, storage };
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
