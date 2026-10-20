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
  videoSessionHash: string;
  
  @Column({ type: 'text', nullable: true })
  chunkHashes: string; // JSON array of chunk hashes
  
  @CreateDateColumn()
  createdAt: Date;
}
