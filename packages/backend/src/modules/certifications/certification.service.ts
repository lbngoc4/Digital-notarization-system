import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { keccak256, toUtf8Bytes } from 'ethers';
import { CertificationEntity } from '../../entities/certification.entity';
import { BlockchainService, chainErrorMessage } from '../blockchain/blockchain.service';
import { CertifyCopyDto, CertifySignatureDto, SIGNATURE_BLOCKED } from './certification.dto';
import { merkleProof, merkleRoot, verifyMerkleProof } from './merkle';

const PREFIX = { COPY: 'SAO', SIGNATURE: 'CTCK' } as const;
type Kind = keyof typeof PREFIX;
type Notary = { id: string; did: string };

const NUMBER_RE = /^(SAO|CTCK)-\d{4}-\d{6}$/;

/**
 * Light certifications: a certified copy of an original (chứng thực bản sao từ bản chính) and the certification of a
 * signature (chứng thực chữ ký). No drafting, no parties' proofs and no token: the notary attests, the register
 * numbers it per year and kind, and the certifications are anchored in batches (a Merkle root on-chain).
 * A signature on a document that is a transaction (a contract, a will, a power of attorney...) is NOT certified
 * here: it has to be notarized as a case.
 */
@Injectable()
export class CertificationService {
  private readonly logger = new Logger(CertificationService.name);

  constructor(
    @InjectRepository(CertificationEntity) private certs: Repository<CertificationEntity>,
    private chain: BlockchainService,
  ) {}

  private async nextSeq(kind: Kind, year: number): Promise<number> {
    const rows: { n: number | null }[] = await this.certs.manager.query(`SELECT MAX("seq") AS n FROM "certifications" WHERE "kind" = ? AND "year" = ?`, [kind, year]);
    return (rows[0]?.n ?? 0) + 1;
  }

  private async issue(kind: Kind, fields: Partial<CertificationEntity> & { docHash: string }, notary: Notary, extra: Record<string, unknown>) {
    const year = new Date().getFullYear();
    for (let attempt = 0; ; attempt++) {
      const seq = await this.nextSeq(kind, year);
      const number = `${PREFIX[kind]}-${year}-${String(seq).padStart(6, '0')}`;
      const issuedAt = new Date().toISOString();
      // The text hashed into the leaf: sorted keys, so anyone can rebuild it
      const body: Record<string, unknown> = { docHash: fields.docHash, issuedAt, kind, notaryDid: notary.did, number, ...extra };
      const payload = JSON.stringify(Object.fromEntries(Object.entries(body).sort(([a], [b]) => (a < b ? -1 : 1))));
      try {
        return await this.certs.save(
          this.certs.create({ ...fields, kind, year, seq, number, notaryId: notary.id, notaryDid: notary.did, payload, leaf: keccak256(toUtf8Bytes(payload)), batchId: null, leafIndex: null, proof: null }),
        );
      } catch (err: any) {
        if (!/UNIQUE|unique|duplicate/i.test(err?.message || '') || attempt >= 5) throw err;
      }
    }
  }

  async certifyCopy(dto: CertifyCopyDto, notary: Notary) {
    if (!dto.originalSighted) throw new BadRequestException('A copy is certified only against the original: the notary must have seen it');
    return this.view(await this.issue('COPY', { docHash: dto.docHash, docName: dto.docName, pageCount: dto.pageCount }, notary, { pageCount: dto.pageCount }));
  }

  async certifySignature(dto: CertifySignatureDto, notary: Notary) {
    if (SIGNATURE_BLOCKED.includes(dto.documentKind)) {
      throw new BadRequestException(`A signature on a ${dto.documentKind.replace(/_/g, ' ').toLowerCase()} cannot be certified: this is a transaction and has to be notarized`);
    }
    if (!dto.signedInPresence) throw new BadRequestException('A signature is certified only when the person signs in front of the notary');
    return this.view(
      await this.issue('SIGNATURE', { docHash: dto.docHash, docName: dto.docName, documentKind: dto.documentKind, signerDid: dto.signerDid }, notary, { documentKind: dto.documentKind, signerDid: dto.signerDid }),
    );
  }

  /** What the notary sees; the signer's DID is kept out of the public view */
  private view(c: CertificationEntity) {
    const { payload, proof, ...rest } = c as any;
    return { ...rest, anchored: c.batchId !== null };
  }

  async list() {
    return (await this.certs.find({ order: { createdAt: 'DESC' } })).map((c) => this.view(c));
  }

  /** Anchor everything not yet anchored as one batch and give each certification its Merkle proof. */
  async anchorPending(notary: Notary) {
    if (!this.chain.isConnected || !this.chain.anchorAvailable) throw new ServiceUnavailableException('The anchoring contract is not available');
    const pending = (await this.certs.find({ where: { batchId: IsNull() } })).sort((a, b) => a.number.localeCompare(b.number));
    if (pending.length === 0) throw new BadRequestException('Nothing to anchor: every certification is anchored already');
    const leaves = pending.map((c) => c.leaf);
    const root = merkleRoot(leaves);
    let batch: { batchId: number; txHash: string };
    try {
      batch = await this.chain.anchorBatch(root, pending.length);
    } catch (err: any) {
      this.logger.error(`Anchoring failed: ${err.message}`);
      throw new BadRequestException(`On-chain anchoring failed: ${chainErrorMessage(err)}`);
    }
    for (let i = 0; i < pending.length; i++) {
      pending[i].batchId = batch.batchId;
      pending[i].leafIndex = i;
      pending[i].proof = JSON.stringify(merkleProof(leaves, i));
      await this.certs.save(pending[i]);
    }
    this.logger.log(`Anchored batch ${batch.batchId} (${pending.length}) for notary ${notary.id}`);
    return { batchId: batch.batchId, root, count: pending.length, txHash: batch.txHash, numbers: pending.map((c) => c.number) };
  }

  /** Public: the certification, and whether it is in a batch whose root the chain holds */
  async verify(number: string) {
    const n = String(number ?? '').toUpperCase();
    if (!NUMBER_RE.test(n)) throw new NotFoundException(`No certification found for ${number}`);
    const c = await this.certs.findOne({ where: { number: n } });
    if (!c) throw new NotFoundException(`No certification found for ${number}`);
    const leafOk = keccak256(toUtf8Bytes(c.payload)) === c.leaf;
    let anchor: any = null;
    if (c.batchId !== null) {
      const batch = await this.chain.getAnchorBatch(c.batchId);
      const proof: string[] = c.proof ? JSON.parse(c.proof) : [];
      anchor = batch
        ? { batchId: c.batchId, root: batch.root, count: batch.count, anchoredAt: batch.anchoredAt, proofValid: leafOk && verifyMerkleProof(c.leaf, proof, batch.root) }
        : { batchId: c.batchId, proofValid: false, error: 'The batch is not on the chain this service reads' };
    }
    return {
      number: c.number,
      kind: c.kind,
      docHash: c.docHash,
      docName: c.docName,
      documentKind: c.documentKind,
      pageCount: c.pageCount,
      notaryDid: c.notaryDid,
      issuedAt: c.createdAt,
      signerPresent: c.kind === 'SIGNATURE' ? true : undefined,
      intact: leafOk,
      anchored: c.batchId !== null,
      anchor,
    };
  }
}
