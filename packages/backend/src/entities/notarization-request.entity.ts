import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum WorkflowState {
  INITIATED = 'INITIATED',
  VIDEO_VERIFIED = 'VIDEO_VERIFIED',
  SIGNED_CA = 'SIGNED_CA',
  NOTARIZED_MINTED = 'NOTARIZED_MINTED',
  REVOKED = 'REVOKED',
}

@Entity('notarization_requests')
export class NotarizationRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;
  
  @Column({ nullable: true })
  onChainId: string; // uint256 from contract
  
  @Column()
  citizenDid: string;
  
  @Column()
  citizenAddress: string;
  
  @Column()
  docHash: string;
  
  @Column({ nullable: true })
  docName: string;
  
  @Column({ nullable: true })
  documentType: string;
  
  /** CID of the ENCRYPTED document object (set when the document is uploaded; this is what goes on-chain) */
  @Column({ nullable: true })
  ipfsCid: string;

  /** Size in bytes of the original document (checked against docHash on upload) */
  @Column({ type: 'integer', nullable: true })
  docSize: number;

  /** Where the encrypted object lives: 'local' or 'ipfs' */
  @Column({ nullable: true })
  docBackend: string;
  
  @Column({ type: 'varchar', default: WorkflowState.INITIATED })
  state: WorkflowState;
  
  @Column({ nullable: true })
  videoSessionHash: string;
  
  @Column({ nullable: true })
  videoRoomId: string;
  
  @Column({ nullable: true })
  notaryAddress: string;
  
  @Column({ nullable: true })
  notaryDid: string;
  
  @Column({ nullable: true })
  caSignature: string; // raw ECDSA r||s, hex (what goes on-chain)

  /** JSON CaEnvelope: signed payload + signature + the notary's certificate */
  @Column({ type: 'text', nullable: true })
  caEnvelope: string;
  
  @Column({ nullable: true })
  sbtTokenId: string;

  /**
   * Public certificate number, CC-<year>-<6-digit sequence> (e.g. CC-2026-000001). Issued by this service when the
   * certificate is minted and unique across the database, unlike sbtTokenId, which restarts at 1 on a new chain.
   */
  @Index('UQ_notarization_certificate_number', { unique: true })
  @Column({ type: 'varchar', nullable: true })
  certificateNumber: string;
  
  @Column({ type: 'text', nullable: true })
  zkpProofJson: string; // stored as JSON string
  
  @Column({ nullable: true })
  publicSignals: string; // comma-separated
  
  @Column({ nullable: true })
  citizenIdCommitmentHash: string;
  
  @CreateDateColumn()
  createdAt: Date;
  
  @UpdateDateColumn()
  updatedAt: Date;
}
