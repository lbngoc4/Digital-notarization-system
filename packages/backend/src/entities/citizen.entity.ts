import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('citizens')
export class CitizenEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;
  
  @Column({ unique: true })
  citizenId: string;
  
  @Column()
  did: string;
  
  @Column()
  address: string; // Ethereum address
  
  @Column({ nullable: true })
  vcJson: string; // Full VC as JSON string
  
  @CreateDateColumn()
  createdAt: Date;
}
