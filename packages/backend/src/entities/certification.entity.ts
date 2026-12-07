import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A light certification: a certified copy (chứng thực bản sao từ bản chính) or a certification of a signature.
 * It has no token and no parties' proofs: the notary attests, the register numbers it per year and kind, and a
 * batch of them is anchored on-chain by its Merkle root.
 */
@Entity('certifications')
@Index('UQ_certifications_register', ['kind', 'year', 'seq'], { unique: true })
export class CertificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** COPY | SIGNATURE */
  @Column()
  kind: string;

  /** The register is kept per year and kind */
  @Column({ type: 'integer' })
  year: number;

  @Column({ type: 'integer' })
  seq: number;

  /** SAO-<year>-<seq> (copy) | CTCK-<year>-<seq> (signature) */
  @Index({ unique: true })
  @Column()
  number: string;

  @Column()
  docHash: string;

  @Column({ nullable: true })
  docName: string;

  /** What the signed paper is (signature certification only) */
  @Column({ nullable: true })
  documentKind: string;

  @Column({ nullable: true })
  signerDid: string;

  @Column({ type: 'integer', nullable: true })
  pageCount: number;

  @Column()
  notaryId: string;

  @Column()
  notaryDid: string;

  /** The exact text that was hashed into the leaf (so the leaf can be recomputed by anyone who has it) */
  @Column({ type: 'text' })
  payload: string;

  @Column()
  leaf: string;

  @Column({ type: 'integer', nullable: true })
  batchId: number | null;

  @Column({ type: 'integer', nullable: true })
  leafIndex: number | null;

  /** Merkle proof (JSON array of hashes) once the batch is anchored */
  @Column({ type: 'text', nullable: true })
  proof: string | null;

  @CreateDateColumn()
  createdAt: Date;
}
