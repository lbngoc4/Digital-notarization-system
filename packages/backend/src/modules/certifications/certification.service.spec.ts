import { CertificationService } from './certification.service';
import { merkleProof, merkleRoot, verifyMerkleProof } from './merkle';
import { id } from 'ethers';

class FakeCerts {
  rows: any[] = [];
  manager = {
    query: jest.fn(async (_sql: string, [kind, year]: [string, number]) => {
      const seqs = this.rows.filter((r) => r.kind === kind && r.year === year).map((r) => r.seq);
      return [{ n: seqs.length ? Math.max(...seqs) : null }];
    }),
  };
  create = (o: any) => ({ ...o });
  async save(o: any) {
    if (o.id === undefined) {
      if (this.rows.some((r) => r.number === o.number)) throw new Error('UNIQUE constraint failed');
      o.id = `id-${this.rows.length + 1}`;
      o.createdAt = new Date();
    }
    if (!this.rows.includes(o)) this.rows.push(o);
    return o;
  }
  async find(opts?: any) {
    const w = opts?.where ?? {};
    return this.rows.filter((r) => Object.entries(w).every(([k, v]: any) => (v && v._type === 'isNull' ? r[k] === null : r[k] === v)));
  }
  async findOne({ where }: any) {
    return this.rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)) ?? null;
  }
}

const notary = { id: 'n1', did: 'did:notary:1' };
const H = '0x' + 'ab'.repeat(32);

function setup() {
  const repo = new FakeCerts();
  const anchored: any[] = [];
  const chain: any = {
    isConnected: true,
    anchorAvailable: true,
    anchorBatch: jest.fn(async (root: string, count: number) => (anchored.push({ root, count, anchoredAt: 1 }), { batchId: anchored.length, txHash: 'tx' })),
    getAnchorBatch: jest.fn(async (id: number) => anchored[id - 1] ?? null),
  };
  return { svc: new CertificationService(repo as any, chain), repo, chain, anchored };
}

describe('merkle tree', () => {
  it.each([1, 2, 3, 4, 5, 8, 9])('every leaf of %i verifies against the root, and no other leaf does', (n) => {
    const leaves = Array.from({ length: n }, (_, i) => id(`leaf-${i}`));
    const root = merkleRoot(leaves);
    leaves.forEach((l, i) => expect(verifyMerkleProof(l, merkleProof(leaves, i), root)).toBe(true));
    expect(verifyMerkleProof(id('stranger'), merkleProof(leaves, 0), root)).toBe(false);
  });
});

describe('light certifications', () => {
  it('numbers each kind per year on its own, SAO for copies and CTCK for signatures', async () => {
    const { svc } = setup();
    const y = new Date().getFullYear();
    expect((await svc.certifyCopy({ docHash: H, docName: 'a.pdf', pageCount: 2, originalSighted: true }, notary) as any).number).toBe(`SAO-${y}-000001`);
    expect((await svc.certifyCopy({ docHash: H, docName: 'b.pdf', pageCount: 1, originalSighted: true }, notary) as any).number).toBe(`SAO-${y}-000002`);
    expect((await svc.certifySignature({ docHash: H, docName: 'c.pdf', documentKind: 'APPLICATION', signerDid: 'did:key:zA', signedInPresence: true }, notary) as any).number).toBe(`CTCK-${y}-000001`);
  });

  it('a copy needs the original seen', async () => {
    const { svc } = setup();
    await expect(svc.certifyCopy({ docHash: H, docName: 'a.pdf', pageCount: 2, originalSighted: false }, notary)).rejects.toThrow(/original/);
  });

  it.each(['CONTRACT', 'TRANSACTION', 'WILL', 'POWER_OF_ATTORNEY', 'PROPERTY_TRANSFER'])('a signature on a %s is not certified: it has to be notarized', async (kind) => {
    const { svc, repo } = setup();
    await expect(svc.certifySignature({ docHash: H, docName: 'x.pdf', documentKind: kind, signerDid: 'did:key:zA', signedInPresence: true }, notary)).rejects.toThrow(/has to be notarized/);
    expect(repo.rows).toHaveLength(0);
  });

  it('a signature is certified only in presence', async () => {
    const { svc } = setup();
    await expect(svc.certifySignature({ docHash: H, docName: 'x.pdf', documentKind: 'DECLARATION', signerDid: 'did:key:zA', signedInPresence: false }, notary)).rejects.toThrow(/in front of the notary/);
  });

  it('anchors every pending certification as one batch; each then verifies against the on-chain root', async () => {
    const { svc, chain } = setup();
    const nums: string[] = [];
    for (let i = 0; i < 5; i++) nums.push(((await svc.certifyCopy({ docHash: '0x' + String(i).repeat(64), docName: `${i}.pdf`, pageCount: 1, originalSighted: true }, notary)) as any).number);
    expect((await svc.verify(nums[0])).anchored).toBe(false);
    const out = await svc.anchorPending(notary);
    expect(out.count).toBe(5);
    expect(chain.anchorBatch).toHaveBeenCalledTimes(1);
    for (const n of nums) {
      const v: any = await svc.verify(n);
      expect(v).toMatchObject({ anchored: true, intact: true });
      expect(v.anchor.proofValid).toBe(true);
    }
    await expect(svc.anchorPending(notary)).rejects.toThrow(/Nothing to anchor/);
    // a later one goes into the next batch
    const later = (await svc.certifyCopy({ docHash: H, docName: 'late.pdf', pageCount: 1, originalSighted: true }, notary)) as any;
    await svc.anchorPending(notary);
    expect((await svc.verify(later.number) as any).anchor.batchId).toBe(2);
  });

  it('a changed record no longer matches its leaf, and a wrong root fails the proof', async () => {
    const { svc, repo, anchored } = setup();
    const c = (await svc.certifyCopy({ docHash: H, docName: 'a.pdf', pageCount: 1, originalSighted: true }, notary)) as any;
    await svc.certifyCopy({ docHash: H, docName: 'b.pdf', pageCount: 1, originalSighted: true }, notary);
    await svc.anchorPending(notary);
    anchored[0].root = id('other root');
    expect(((await svc.verify(c.number)) as any).anchor.proofValid).toBe(false);
    anchored[0].root = merkleRoot(repo.rows.map((r) => r.leaf));
    repo.rows[0].payload = repo.rows[0].payload.replace('1', '2');
    const v: any = await svc.verify(c.number);
    expect(v.intact).toBe(false);
    expect(v.anchor.proofValid).toBe(false);
  });

  it('unknown or malformed numbers are not found; the public view hides the signer', async () => {
    const { svc } = setup();
    await expect(svc.verify('nope')).rejects.toThrow(/No certification/);
    await expect(svc.verify('SAO-2026-000099')).rejects.toThrow(/No certification/);
    const c = (await svc.certifySignature({ docHash: H, docName: 'x.pdf', documentKind: 'DECLARATION', signerDid: 'did:key:zSecret', signedInPresence: true }, notary)) as any;
    expect(JSON.stringify(await svc.verify(c.number))).not.toContain('zSecret');
  });
});
