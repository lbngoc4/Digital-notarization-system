import { Injectable } from '@nestjs/common';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SessionEntity } from '../../entities/session.entity';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class SessionService {
  constructor(
    @InjectRepository(SessionEntity)
    private sessionRepo: Repository<SessionEntity>,
  ) {}
  
  async createSession(roomId: string, requestId: string): Promise<SessionEntity> {
    const session = this.sessionRepo.create({ roomId, requestId, isActive: true, startedAt: new Date() });
    return this.sessionRepo.save(session);
  }
  
  async addChunkHash(roomId: string, chunkHash: string): Promise<void> {
    const session = await this.sessionRepo.findOne({ where: { roomId } });
    if (!session) return;
    const hashes = session.chunkHashes ? JSON.parse(session.chunkHashes) : [];
    hashes.push(chunkHash);
    session.chunkHashes = JSON.stringify(hashes);
    await this.sessionRepo.save(session);
  }
  
  async sealSession(roomId: string): Promise<{ videoSessionHash: string; sessionEntity: SessionEntity }> {
    const session = await this.sessionRepo.findOne({ where: { roomId } });
    if (!session) throw new Error('Session not found');
    
    const chunkHashes: string[] = session.chunkHashes ? JSON.parse(session.chunkHashes) : [];
    
    // Compute Merkle-root-like hash: hash of all chunk hashes concatenated
    let videoSessionHash: string;
    if (chunkHashes.length === 0) {
      // No chunks - hash based on room metadata
      const metaStr = `${roomId}:${session.startedAt?.toISOString()}:${new Date().toISOString()}`;
      videoSessionHash = bytesToHex(sha256(new TextEncoder().encode(metaStr)));
    } else {
      // Iteratively hash: H(H(c1) || H(c2) || ...)
      let combined = chunkHashes.join('');
      videoSessionHash = bytesToHex(sha256(new TextEncoder().encode(combined)));
    }
    
    session.videoSessionHash = videoSessionHash;
    session.isActive = false;
    session.endedAt = new Date();
    const saved = await this.sessionRepo.save(session);
    return { videoSessionHash, sessionEntity: saved };
  }
  
  async getSession(roomId: string): Promise<SessionEntity | null> {
    return this.sessionRepo.findOne({ where: { roomId } });
  }
}
