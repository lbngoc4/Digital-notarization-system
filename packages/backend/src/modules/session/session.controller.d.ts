import { SessionService } from './session.service';
export declare class SessionController {
    private readonly sessionService;
    constructor(sessionService: SessionService);
    createSession(body: {
        roomId: string;
        requestId: string;
    }): Promise<import("../../entities/session.entity").SessionEntity>;
    sealSession(body: {
        roomId: string;
    }): Promise<{
        videoSessionHash: string;
        sessionEntity: import("../../entities/session.entity").SessionEntity;
    }>;
    getSession(roomId: string): Promise<import("../../entities/session.entity").SessionEntity>;
}
//# sourceMappingURL=session.controller.d.ts.map