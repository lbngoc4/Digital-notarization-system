import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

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
  
  @Column({ nullable: true })
  ipfsCid: string;
  
  @Column({ type: 'text', enum: WorkflowState, default: WorkflowState.INITIATED })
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
  caSignature: string;
  
  @Column({ nullable: true })
  sbtTokenId: string;
  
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
