import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';
import { WorkflowState } from './notarization-request.entity';

/**
 * A multi-party case (a notarization run under a case profile). The original single-citizen flow keeps its own
 * table (notarization_requests) and is the built-in profile LEGACY_SINGLE; both live on the same contract.
 */
@Entity('cases')
export class CaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  profileId: string;

  @Column({ type: 'integer' })
  profileVersion: number;

  /** keccak256 of the profile as it was when the case was opened (anchored on-chain too) */
  @Column()
  profileHash: string;

  @Column({ nullable: true })
  onChainId: string;

  @Column()
  docHash: string;

  @Column({ nullable: true })
  docName: string;

  @Column({ type: 'varchar', default: WorkflowState.INITIATED })
  state: WorkflowState;

  /** The certificate stops being valid at this moment; null = does not expire */
  @Column({ type: 'datetime', nullable: true })
  expiresAt: Date | null;

  @Column({ nullable: true })
  ipfsCid: string;

  @Column({ type: 'integer', nullable: true })
  docSize: number;

  @Column({ nullable: true })
  docBackend: string;

  /** One hash over the sealed video session of every party */
  @Column({ nullable: true })
  videoSessionHash: string;

  @Column({ nullable: true })
  notaryAddress: string;

  @Column({ nullable: true })
  notaryDid: string;

  @Column({ nullable: true })
  caSignature: string;

  @Column({ type: 'text', nullable: true })
  caEnvelope: string;

  /** The notary office's seal over the same facts (second signature, Điều 64 Luật CC); the notary's signature commits to it */
  @Column({ type: 'text', nullable: true })
  orgSeal: string;

  /** Simulated RFC 3161 token over the notary's signature */
  @Column({ type: 'text', nullable: true })
  timestampToken: string;

  /** The notary refused the case (Điều 42(2) Luật CC): kept with the reason, never minted */
  @Column({ type: 'datetime', nullable: true })
  rejectedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  rejectReason: string;

  @Column({ nullable: true })
  sbtTokenId: string;

  /** The asset the transaction is about, as the client wrote it (normalized), and the hash that is locked on-chain */
  @Column({ nullable: true })
  assetRef: string;

  @Column({ nullable: true })
  assetKey: string;

  /** IN_PERSON | E_DIRECT | E_REMOTE: how the case is conducted (the contract checks it against the profile) */
  @Column({ type: 'varchar', default: 'E_DIRECT' })
  channel: string;

  /** Urgent case (e.g. a will of someone in danger of death): the certificate is valid for a short time only */
  @Column({ type: 'boolean', default: false })
  urgent: boolean;

  /** End of the public notice (read from the contract, which will not let the notary seal before it) */
  @Column({ type: 'datetime', nullable: true })
  noticeEndsAt: Date | null;

  /** The (simulated) commune confirmed the notice was posted */
  @Column({ type: 'datetime', nullable: true })
  noticeConfirmedAt: Date | null;

  @Column({ nullable: true })
  noticeLocation: string;

  /** This case amends or cancels another one (the original is never edited) */
  @Column({ nullable: true })
  amendsCaseId: string;

  /** AMEND | CANCEL */
  @Column({ nullable: true })
  amendKind: string;

  /** Set on the ORIGINAL once a cancelling case was issued, or a court decision revoked it */
  @Column({ nullable: true })
  cancelledByCaseId: string;

  @Column({ type: 'datetime', nullable: true })
  cancelledAt: Date | null;

  @Column({ nullable: true })
  courtRef: string;

  /** A witness is required (e.g. the testator cannot read or sign) */
  @Column({ type: 'boolean', default: false })
  needsWitness: boolean;

  /** Hash of every page of the document (JSON array), fixed when the document is stored; for pages signed one by one */
  @Column({ type: 'text', nullable: true })
  pageHashes: string;

  /** Merkle root of the parties (wallet, role, commitment), signed by the notary and recorded on-chain at the mint */
  @Column({ nullable: true })
  partiesRoot: string;

  @Index('UQ_cases_certificate_number', { unique: true })
  @Column({ type: 'varchar', nullable: true })
  certificateNumber: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

export enum PartyStatus {
  INVITED = 'INVITED',
  JOINED = 'JOINED',
}

@Entity('case_parties')
@Index('UQ_case_party_position', ['caseId', 'position'], { unique: true })
export class CasePartyEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_case_parties_caseId')
  @Column()
  caseId: string;

  /** Position in the invitation list = party index on-chain */
  @Column({ type: 'integer' })
  position: number;

  @Column()
  role: string;

  @Column()
  address: string; // lower-case

  @Column({ nullable: true })
  did: string;

  @Column({ type: 'varchar', default: PartyStatus.INVITED })
  status: PartyStatus;

  /** ZK identity commitment (decimal), from the party's age proof */
  @Column({ nullable: true })
  commitment: string;

  @Column({ type: 'text', nullable: true })
  zkpProofJson: string;

  @Column({ nullable: true })
  publicSignals: string;

  /** Each party has their own video room with the notary */
  @Index('IDX_case_parties_videoRoomId')
  @Column()
  videoRoomId: string;

  @Column({ nullable: true })
  videoSessionHash: string;

  @Column({ type: 'datetime', nullable: true })
  joinedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}

/** A party's own signature over the document hash (EIP-712 PartySign) */
@Entity('case_signatures')
@Index('UQ_case_signature_party', ['caseId', 'position'], { unique: true })
export class CaseSignatureEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_case_signatures_caseId')
  @Column()
  caseId: string;

  @Column({ type: 'integer' })
  position: number;

  @Column()
  address: string;

  @Column()
  docHash: string;

  @Column({ default: 'EIP712-PartySign' })
  scheme: string;

  @Column()
  signature: string;

  /** Signature over the list of page hashes (profiles whose pages are signed one by one) */
  @Column({ type: 'text', nullable: true })
  pagesSignature: string;

  @CreateDateColumn()
  signedAt: Date;
}

/** Photo of a party at the moment of signing (Điều 46 NĐ104: mandatory). Stored encrypted; only its hash is shown around. */
@Entity('case_evidence')
@Index('UQ_case_evidence_party_kind', ['caseId', 'position', 'kind'], { unique: true })
export class CaseEvidenceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_case_evidence_caseId')
  @Column()
  caseId: string;

  @Column({ type: 'integer' })
  position: number;

  @Column({ default: 'SIGNING_PHOTO' })
  kind: string;

  @Column()
  mime: string;

  @Column({ type: 'integer' })
  size: number;

  /** sha256 of the image bytes */
  @Column()
  sha256: string;

  @Column()
  storageRef: string;

  @CreateDateColumn()
  capturedAt: Date;
}

/** A check against an outside source (here a simulated registry), kept with its answer */
@Entity('case_checks')
export class CaseCheckEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_case_checks_caseId')
  @Column()
  caseId: string;

  /** ASSET_REGISTRY | ASSET_OWNER | CAPACITY | FREE_WILL (a notary's statement) */
  @Column()
  kind: string;

  @Column()
  source: string;

  /** CLEAR | RESTRAINED | MORTGAGED | NOT_FOUND | OWNER_MISMATCH | OWNER_UNVERIFIED | PASS | FAIL */
  @Column()
  result: string;

  @Column({ type: 'text', nullable: true })
  detail: string;

  @Column({ nullable: true })
  by: string;

  @CreateDateColumn()
  checkedAt: Date;
}

/** Append-only log of what happened to a case */
@Entity('case_events')
export class CaseEventEntity {
  @PrimaryGeneratedColumn('increment')
  id: number;

  @Index('IDX_case_events_caseId')
  @Column()
  caseId: string;

  /** 'notary:<id>', 'party:<address>' or 'system' */
  @Column()
  actor: string;

  @Column()
  type: string;

  @Column({ type: 'text', nullable: true })
  payload: string;

  @CreateDateColumn()
  at: Date;
}

/** Notes attached to an issued certificate: technical corrections and certified copies handed out */
@Entity('case_notes')
export class CaseNoteEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_case_notes_caseId')
  @Column()
  caseId: string;

  /** CORRECTION | COPY */
  @Column()
  kind: string;

  /** Order within the case and kind (copy 1, 2, 3...) */
  @Column({ type: 'integer' })
  seq: number;

  @Column({ type: 'text' })
  text: string;

  @Column({ nullable: true })
  by: string;

  @CreateDateColumn()
  createdAt: Date;
}

/** A complaint against a public notice (anyone may file one). An open one holds the case. */
@Entity('case_complaints')
export class CaseComplaintEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_case_complaints_caseId')
  @Column()
  caseId: string;

  @Column({ type: 'text' })
  text: string;

  /** How the notary can reach the person (free text) */
  @Column({ nullable: true })
  contact: string;

  @Column({ type: 'datetime', nullable: true })
  resolvedAt: Date | null;

  /** DISMISSED (the notice goes on) | UPHELD (the case is refused) */
  @Column({ nullable: true })
  outcome: string;

  @Column({ type: 'text', nullable: true })
  note: string;

  @Column({ nullable: true })
  resolvedBy: string;

  @CreateDateColumn()
  createdAt: Date;
}

export const CASE_ENTITIES = [CaseEntity, CasePartyEntity, CaseSignatureEntity, CaseEventEntity, CaseEvidenceEntity, CaseCheckEntity, CaseComplaintEntity, CaseNoteEntity];
