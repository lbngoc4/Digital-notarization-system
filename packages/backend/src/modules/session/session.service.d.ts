import { Repository } from 'typeorm';
import { SessionEntity } from '../../entities/session.entity';
export declare class SessionService {
    private sessionRepo;
    constructor(sessionRepo: Repository<SessionEntity>);
    createSession(roomId: string, requestId: string): Promise<SessionEntity>;
    addChunkHash(roomId: string, chunkHash: string): Promise<void>;
    sealSession(roomId: string): Promise<{
        videoSessionHash: string;
        sessionEntity: SessionEntity;
    }>;
    getSession(roomId: string): Promise<SessionEntity | null>;
}
//# sourceMappingURL=session.service.d.ts.map