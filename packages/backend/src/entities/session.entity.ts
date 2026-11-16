import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('sessions')
export class SessionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;
  
  @Column({ unique: true })
  roomId: string;
  
  @Column({ nullable: true })
  citizenAddress: string;
  
  @Column({ nullable: true })
  notaryAddress: string;
  
  @Column({ nullable: true })
  requestId: string;
  
  @Column({ default: false })
  isActive: boolean;
  
  @Column({ nullable: true })
  startedAt: Date;
  
  @Column({ nullable: true })
  endedAt: Date;
  
  @Column({ nullable: true })
  notaryId: string;

  @Column({ nullable: true })
  notaryDid: string;

  /** JSON: [{ role, joinedAt, leftAt }] built from authenticated signaling events (server clock) */
  @Column({ type: 'text', nullable: true })
  presenceJson: string;

  /** JSON: { citizen?: {count, bytes, head}, notary?: {...} } hash chain of the recording chunks the server received */
  @Column({ type: 'text', nullable: true })
  ledgerJson: string;

  /** JSON: the sealed session record whose canonical hash is videoSessionHash */
  @Column({ type: 'text', nullable: true })
  sealedRecordJson: string;

  @Column({ nullable: true })
  videoSessionHash: string;
  
  @Column({ type: 'text', nullable: true })
  chunkHashes: string; // JSON array of chunk hashes
  
  @CreateDateColumn()
  createdAt: Date;
}
