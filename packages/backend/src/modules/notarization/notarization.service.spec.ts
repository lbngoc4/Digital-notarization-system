import { createHash } from 'crypto';
import { WorkflowState as S } from '../../entities/notarization-request.entity';
import { NotarizationService } from './notarization.service';

const DOC = Buffer.from('the document');
const DOC_HASH = '0x' + createHash('sha256').update(DOC).digest('hex');

class FakeRepo {
  rows: any[] = [];
  create = (o: any) => ({ ...o });
  private match(where: any, r: any) {
    return Object.entries(where || {}).every(([k, v]: [string, any]) =>
      v && typeof v === 'object' && v.type === 'like' ? String(r[k] ?? '').startsWith(String(v.value).replace(/%$/, '')) : r[k] === v);
  }
  async findOne({ where, order }: any) {
    const hit = this.rows.filter((r) => this.match(where, r));
    if (order) {
      const [[key, dir]] = Object.entries(order) as [string, string][];
      hit.sort((a, b) => (String(a[key]) < String(b[key]) ? -1 : 1) * (dir === 'DESC' ? -1 : 1));
      return hit[0];
    }
    return hit[hit.length - 1];
  }
  async find(opts?: any) { return this.rows.filter((r) => this.match(opts?.where, r)); }
  async save(o: any) {
    if (!o.id) o.id = 'id-' + (this.rows.length + 1);
    if (!this.rows.includes(o)) this.rows.push(o);
    return o;
  }
}

const baseRow = (over: any = {}) => ({
  id: 'r1', onChainId: '7', citizenDid: 'did:key:zC', citizenAddress: '0xabc', docHash: DOC_HASH, documentType: 'PROPERTY_DEED',
  videoRoomId: 'room1', state: S.INITIATED, ...over,
});

function setup(opts: { offline?: boolean; connected?: boolean } = {}) {
  const repo = new FakeRepo();
  const chain: any = {
    isConnected: opts.connected ?? true,
    initiateRequest: jest.fn(async () => ({ requestId: '7' })),
    recordVideoSession: jest.fn(async () => 'tx'),
    submitCASignature: jest.fn(async () => 'tx'),
    mintNotarization: jest.fn(async () => ({ tokenId: '5', txHash: 'tx' })),
    assertReachable: jest.fn(async () => undefined),
    getRequest: jest.fn(async () => null),
    listRequestEvents: jest.fn(async () => []),
  };
  const session: any = { getEvidence: jest.fn(async () => null), seal: jest.fn(async () => ({ videoSessionHash: '0x' + '11'.repeat(32), startedAtUnix: 1, endedAtUnix: 99 })) };
  const pki: any = {
    caOfNotary: jest.fn(async () => 'VNPT-CA'),
    signAsNotary: jest.fn(async () => ({ signature: 'ab'.repeat(64) })),
    validateEnvelope: jest.fn(async () => ({ valid: true, errors: [] })),
  };
  const identity: any = { verifyVC: jest.fn(async () => ({ valid: true, errors: [] })) };
  const zkp: any = { verifyAgeProof: jest.fn(async () => ({ valid: true })), toSolidity: jest.fn(async () => ({})) };
  const config: any = { get: (k: string) => (k === 'allowOffline' ? !!opts.offline : undefined) };
  const citizenAuth: any = { verifyAndConsume: jest.fn() };
  const auth: any = { issueCitizenToken: jest.fn(() => 'citizen-token') };
  const stored = new Map<string, Buffer>();
  const storage: any = {
    put: jest.fn(async (buf: Buffer, ctx: string) => { stored.set(ctx, buf); return { cid: 'bafkreitest', size: buf.length + 90, backend: 'local' }; }),
    get: jest.fn(async (_cid: string, ctx: string) => stored.get(ctx)),
  };
  const svc = new NotarizationService(repo as any, chain, session, pki, identity, zkp, config, citizenAuth, auth, storage);
  return { svc, repo, chain, session, pki, identity, zkp, citizenAuth, auth, storage };
}

const dto = (over: any = {}) => ({
  citizenAddress: '0xabc', citizenDid: 'did:key:zC', docHash: DOC_HASH, documentType: 'PROPERTY_DEED', docName: 'a.pdf',
  vc: { credentialSubject: { id: 'did:key:zC' } },
  zkpProof: { proof: { pi_a: [] }, publicSignals: ['1', '2', '3', '4', 'commitment', '6', '7'] },
  nonce: 'n', walletSignature: '0xsig', ...over,
});

const notary = { id: 'notary-1', did: 'did:notary:1', address: '0xn' };
const citizenOf = (requestId: string) => ({ citizen: { requestId, address: '0xabc', roomId: 'room1' } as any });

describe('initiating a request', () => {
  it.each(['WILL', 'DI_CHUC', 'MARRIAGE_CERTIFICATE'])('refuses %s on the online channel before touching the nonce or the chain', async (type) => {
    const t = setup();
    await expect(t.svc.initiateRequest(dto({ documentType: type }) as any)).rejects.toThrow(/cannot be notarized online/);
    expect(t.citizenAuth.verifyAndConsume).not.toHaveBeenCalled();
    expect(t.chain.initiateRequest).not.toHaveBeenCalled();
  });

  it('rejects a bad wallet signature before doing any other work', async () => {
    const t = setup();
    t.citizenAuth.verifyAndConsume.mockImplementation(() => { throw new Error('bad signature'); });
    await expect(t.svc.initiateRequest(dto() as any)).rejects.toThrow('bad signature');
    expect(t.identity.verifyVC).not.toHaveBeenCalled();
    expect(t.chain.initiateRequest).not.toHaveBeenCalled();
  });

  it('rejects an invalid credential, a credential for another DID, and an invalid proof: nothing reaches the chain', async () => {
    let t = setup();
    t.identity.verifyVC.mockResolvedValue({ valid: false, errors: ['expired'] });
    await expect(t.svc.initiateRequest(dto() as any)).rejects.toThrow(/Invalid Verifiable Credential: expired/);

    t = setup();
    await expect(t.svc.initiateRequest(dto({ vc: { credentialSubject: { id: 'did:key:zOther' } } }) as any)).rejects.toThrow(/does not match/);

    t = setup();
    t.zkp.verifyAgeProof.mockResolvedValue({ valid: false, error: 'wrong holder' });
    await expect(t.svc.initiateRequest(dto() as any)).rejects.toThrow(/Invalid age proof: wrong holder/);
    expect(t.chain.initiateRequest).not.toHaveBeenCalled();
    expect(t.repo.rows).toHaveLength(0);
  });

  it('answers 409 for a document that is already active, without sending a transaction', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.SIGNED_CA }));
    await expect(t.svc.initiateRequest(dto() as any)).rejects.toMatchObject({ status: 409 });
    expect(t.chain.initiateRequest).not.toHaveBeenCalled();
  });

  it('allows the same document again once the earlier notarization was revoked', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.REVOKED }));
    await expect(t.svc.initiateRequest(dto() as any)).resolves.toMatchObject({ state: S.INITIATED });
  });

  it('writes nothing to the database when the chain refuses (409 for a duplicate, 503 otherwise)', async () => {
    let t = setup();
    t.chain.initiateRequest.mockRejectedValue(new Error('Workflow: document already has an active notarization'));
    await expect(t.svc.initiateRequest(dto() as any)).rejects.toMatchObject({ status: 409 });
    expect(t.repo.rows).toHaveLength(0);

    t = setup();
    t.chain.initiateRequest.mockRejectedValue(Object.assign(new Error('boom'), { shortMessage: 'reverted' }));
    await expect(t.svc.initiateRequest(dto() as any)).rejects.toMatchObject({ status: 503 });
    expect(t.repo.rows).toHaveLength(0);
  });

  it('is unavailable (503) without a chain unless offline mode was explicitly enabled', async () => {
    await expect(setup({ connected: false }).svc.initiateRequest(dto() as any)).rejects.toMatchObject({ status: 503 });
    await expect(setup({ connected: false, offline: true }).svc.initiateRequest(dto() as any)).resolves.toBeDefined();
  });

  it('saves the request with the chain id, returns the citizen token, and hides proof data', async () => {
    const t = setup();
    const out: any = await t.svc.initiateRequest(dto() as any);
    expect(out).toMatchObject({ onChainId: '7', citizenToken: 'citizen-token', state: S.INITIATED, citizenIdCommitmentHash: 'commitment' });
    expect(out.videoRoomId).toMatch(/^[0-9a-f]{16}$/); // chosen by the server
    expect(out.zkpProofJson).toBeUndefined();
    expect(out.publicSignals).toBeUndefined();
    expect(t.repo.rows[0].zkpProofJson).toBeDefined(); // still stored
  });
});

describe('the workflow is strictly ordered', () => {
  it('video -> sign -> mint cannot be done out of order', async () => {
    const t = setup();
    t.repo.rows.push(baseRow());
    await expect(t.svc.submitSignature('r1', notary)).rejects.toThrow(/Invalid state transition to SIGNED_CA/);
    await expect(t.svc.mintNotarization('r1')).rejects.toThrow(/Invalid state transition to MINTED/);
    await t.svc.recordVideoSession('r1', notary);
    await expect(t.svc.recordVideoSession('r1', notary)).rejects.toThrow(/Invalid state transition to VIDEO_VERIFIED/);
  });

  it('an unknown request is a 404 at every step', async () => {
    const t = setup();
    for (const call of [() => t.svc.recordVideoSession('x', notary), () => t.svc.submitSignature('x', notary), () => t.svc.mintNotarization('x')]) {
      await expect(call()).rejects.toMatchObject({ status: 404 });
    }
  });

  it('the request does not advance if the chain call fails', async () => {
    const t = setup();
    t.repo.rows.push(baseRow());
    t.chain.recordVideoSession.mockRejectedValue(new Error('reverted'));
    await expect(t.svc.recordVideoSession('r1', notary)).rejects.toThrow(/On-chain record failed/);
    expect(t.repo.rows[0].state).toBe(S.INITIATED);

    t.chain.recordVideoSession.mockResolvedValue('tx');
    await t.svc.recordVideoSession('r1', notary);
    t.chain.submitCASignature.mockRejectedValue(new Error('reverted'));
    await expect(t.svc.submitSignature('r1', notary)).rejects.toThrow(/On-chain signature failed/);
    expect(t.repo.rows[0].state).toBe(S.VIDEO_VERIFIED);
  });

  it('the seal uses the signed-in notary, never a value from the client', async () => {
    const t = setup();
    t.repo.rows.push(baseRow());
    await t.svc.recordVideoSession('r1', notary);
    expect(t.session.seal).toHaveBeenCalledWith('room1', expect.objectContaining({ notaryId: 'notary-1', docHash: DOC_HASH }));
  });

  it('a signature that fails its own validation is never stored', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.VIDEO_VERIFIED, videoSessionHash: '0x' + '11'.repeat(32) }));
    t.pki.validateEnvelope.mockResolvedValue({ valid: false, errors: ['bad chain'] });
    await expect(t.svc.submitSignature('r1', notary)).rejects.toThrow('Invalid CA Signature');
    expect(t.repo.rows[0].caSignature).toBeUndefined();
    expect(t.chain.submitCASignature).not.toHaveBeenCalled();
  });

  it('a failed mint never invents a token id and stays retryable', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.SIGNED_CA, ipfsCid: 'bafkreitest' }));
    t.chain.mintNotarization.mockRejectedValue(new Error('reverted'));
    await expect(t.svc.mintNotarization('r1')).rejects.toThrow(/On-chain mint failed/);
    expect(t.repo.rows[0]).toMatchObject({ state: S.SIGNED_CA });
    expect(t.repo.rows[0].sbtTokenId).toBeUndefined();

    t.chain.mintNotarization.mockResolvedValue({ tokenId: '5', txHash: 'tx' });
    await expect(t.svc.mintNotarization('r1')).resolves.toMatchObject({ state: S.NOTARIZED_MINTED, sbtTokenId: '5' });
    expect(t.chain.mintNotarization).toHaveBeenLastCalledWith('7', 'bafkreitest');
  });

  it('gives every certificate its own number, even when the chain reuses token ids', async () => {
    const year = new Date().getFullYear();
    const t = setup();
    t.repo.rows.push(baseRow({ id: 'a', state: S.SIGNED_CA, ipfsCid: 'c1' }), baseRow({ id: 'b', state: S.SIGNED_CA, ipfsCid: 'c2', docHash: '0x' + '22'.repeat(32) }));
    // the chain hands out token id 5 both times (as after a restart)
    const first: any = await t.svc.mintNotarization('a');
    const second: any = await t.svc.mintNotarization('b');
    expect(first).toMatchObject({ sbtTokenId: '5', certificateNumber: `CC-${year}-000001` });
    expect(second).toMatchObject({ sbtTokenId: '5', certificateNumber: `CC-${year}-000002` });
  });

  it('does not number a certificate whose mint failed', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.SIGNED_CA, ipfsCid: 'c1' }));
    t.chain.mintNotarization.mockRejectedValue(new Error('reverted'));
    await expect(t.svc.mintNotarization('r1')).rejects.toThrow(/On-chain mint failed/);
    expect(t.repo.rows[0].certificateNumber).toBeUndefined();
  });

  it('looks a certificate up by its number, even when an older row has the same token id', async () => {
    const t = setup({ connected: false });
    t.repo.rows.push(
      baseRow({ id: 'old', state: S.NOTARIZED_MINTED, sbtTokenId: '1', certificateNumber: 'CC-2026-000001', docHash: '0x' + 'aa'.repeat(32), createdAt: new Date('2026-11-17') }),
      baseRow({ id: 'new', state: S.NOTARIZED_MINTED, sbtTokenId: '1', certificateNumber: 'CC-2026-000002', docHash: '0x' + 'bb'.repeat(32), createdAt: new Date('2026-11-18') }),
    );
    await expect(t.svc.verifyByTokenId('CC-2026-000001')).resolves.toMatchObject({ certificateNumber: 'CC-2026-000001', record: { docHash: '0x' + 'aa'.repeat(32) } });
    await expect(t.svc.verifyByTokenId('cc-2026-000002')).resolves.toMatchObject({ certificateNumber: 'CC-2026-000002', record: { docHash: '0x' + 'bb'.repeat(32) } });
    await expect(t.svc.verifyByTokenId('CC-2026-000099')).rejects.toMatchObject({ status: 404 });
  });

  it('refuses a certificate number the current chain does not hold (stale database after a chain reset)', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ id: 'old', state: S.NOTARIZED_MINTED, sbtTokenId: '1', certificateNumber: 'CC-2026-000001', docHash: '0x' + 'aa'.repeat(32) }));
    (t.chain as any).getSBTRecord = jest.fn(async () => ({ docHash: '0x' + 'bb'.repeat(32), notarySignature: '0x' }));
    await expect(t.svc.verifyByTokenId('CC-2026-000001')).rejects.toMatchObject({ status: 404 });
  });

  it('refuses to mint without a stored document', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.SIGNED_CA }));
    await expect(t.svc.mintNotarization('r1')).rejects.toThrow(/document has not been uploaded/);
    expect(t.chain.mintNotarization).not.toHaveBeenCalled();
  });

  it('refuses every chain step when the chain is unreachable (no offline mode)', async () => {
    const t = setup({ connected: false });
    t.repo.rows.push(baseRow({ state: S.SIGNED_CA, ipfsCid: 'c' }), baseRow({ id: 'r2', videoRoomId: 'r2' }));
    await expect(t.svc.mintNotarization('r1')).rejects.toMatchObject({ status: 503 });
    await expect(t.svc.recordVideoSession('r2', notary)).rejects.toMatchObject({ status: 503 });
  });
});

describe('the document', () => {
  const file = (buffer: Buffer) => ({ buffer, originalname: 'x.pdf' });

  it('is stored only if it is exactly the committed document, and only once', async () => {
    const t = setup();
    t.repo.rows.push(baseRow());
    await expect(t.svc.storeDocument('r1', file(Buffer.from('other')), citizenOf('r1'))).rejects.toThrow(/hash mismatch/);
    expect(t.storage.put).not.toHaveBeenCalled();

    const out: any = await t.svc.storeDocument('r1', file(DOC), citizenOf('r1'));
    expect(out).toMatchObject({ ipfsCid: 'bafkreitest', docSize: DOC.length, docBackend: 'local' });
    expect(t.storage.put).toHaveBeenCalledWith(DOC, 'doc:r1');
    await expect(t.svc.storeDocument('r1', file(DOC), citizenOf('r1'))).rejects.toMatchObject({ status: 409 });
  });

  it('cannot be uploaded or read by another citizen, nor by an anonymous caller', async () => {
    const t = setup();
    t.repo.rows.push(baseRow());
    await expect(t.svc.storeDocument('r1', file(DOC), citizenOf('other'))).rejects.toMatchObject({ status: 403 });
    await expect(t.svc.storeDocument('r1', file(DOC), {})).rejects.toMatchObject({ status: 403 });
    await t.svc.storeDocument('r1', file(DOC), { notary });
    await expect(t.svc.readDocument('r1', citizenOf('other'))).rejects.toMatchObject({ status: 403 });
    await expect(t.svc.readDocument('r1', {})).rejects.toMatchObject({ status: 403 });
    expect((await t.svc.readDocument('r1', citizenOf('r1'))).equals(DOC)).toBe(true);
    expect((await t.svc.readDocument('r1', { notary })).equals(DOC)).toBe(true);
  });

  it('is not accepted for a closed request, and reading before upload is a 404', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.NOTARIZED_MINTED }), baseRow({ id: 'r2' }));
    await expect(t.svc.storeDocument('r1', file(DOC), citizenOf('r1'))).rejects.toThrow(/closed/);
    await expect(t.svc.readDocument('r2', citizenOf('r2'))).rejects.toMatchObject({ status: 404 });
  });

  it('a storage failure (tampered object) is reported without leaking details', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ ipfsCid: 'bafkreitest' }));
    t.storage.get.mockRejectedValue(new Error('Decryption failed: key abc'));
    await expect(t.svc.readDocument('r1', citizenOf('r1'))).rejects.toMatchObject({ status: 503, message: expect.not.stringContaining('abc') });
  });
});

describe('reading requests', () => {
  it('a citizen sees only their own request; a notary sees all; nobody else sees any', async () => {
    const t = setup();
    t.repo.rows.push(baseRow());
    await expect(t.svc.getRequest('r1', citizenOf('r1'))).resolves.toMatchObject({ id: 'r1' });
    await expect(t.svc.getRequest('r1', { notary })).resolves.toMatchObject({ id: 'r1' });
    await expect(t.svc.getRequest('r1', citizenOf('r2'))).rejects.toMatchObject({ status: 403 });
    await expect(t.svc.getRequest('r1')).rejects.toMatchObject({ status: 403 });
    await expect(t.svc.getRequestByRoom('room1', citizenOf('r2'))).rejects.toMatchObject({ status: 403 });
  });

  it('never returns proof data', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ zkpProofJson: '{}', publicSignals: '1,2' }));
    const r: any = await t.svc.getRequest('r1', { notary });
    expect(r.zkpProofJson).toBeUndefined();
    expect(r.publicSignals).toBeUndefined();
    expect((await t.svc.listRequests())[0]).not.toHaveProperty('zkpProofJson');
  });

  it('looks documents up case-insensitively and reports the newest request', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ id: 'old', state: S.REVOKED }), baseRow({ id: 'new', state: S.NOTARIZED_MINTED, sbtTokenId: '5' }));
    const out: any = await t.svc.verifyByDocHash(DOC_HASH.toUpperCase().replace('0X', '0x'));
    expect(out).toMatchObject({ valid: true, tokenId: '5' });
  });
});

describe('reconciliation', () => {
  it('reports without changing anything unless repair is requested', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.SIGNED_CA }));
    t.chain.getRequest.mockResolvedValue({ docHash: DOC_HASH, state: 3n, sbtTokenId: 9n, ipfsCid: 'bafkreitest' });

    const dry = await t.svc.reconcile(false);
    expect(dry.issues).toMatchObject([{ kind: 'DB_BEHIND', repaired: false }]);
    expect(t.repo.rows[0].state).toBe(S.SIGNED_CA);

    const fixed = await t.svc.reconcile(true);
    expect(fixed.issues[0].repaired).toBe(true);
    expect(t.repo.rows[0]).toMatchObject({ state: S.NOTARIZED_MINTED, sbtTokenId: '9' });
  });

  it('never repairs a database that is ahead of the chain, and lists orphans', async () => {
    const t = setup();
    t.repo.rows.push(baseRow({ state: S.SIGNED_CA }));
    t.chain.getRequest.mockResolvedValue({ docHash: DOC_HASH, state: 1n, sbtTokenId: 0n, ipfsCid: '' });
    t.chain.listRequestEvents.mockResolvedValue([{ requestId: '7', docHash: DOC_HASH }, { requestId: '8', docHash: '0x' + 'ee'.repeat(32) }]);
    const out = await t.svc.reconcile(true);
    expect(out.issues).toMatchObject([{ kind: 'DB_AHEAD', repaired: false }]);
    expect(t.repo.rows[0].state).toBe(S.SIGNED_CA);
    expect(out.orphans.map((o) => o.onChainId)).toEqual(['8']);
  });

  it('is a 503 when the chain cannot be reached', async () => {
    const t = setup();
    t.chain.assertReachable.mockRejectedValue(new Error('down'));
    await expect(t.svc.reconcile()).rejects.toMatchObject({ status: 503 });
  });
});
