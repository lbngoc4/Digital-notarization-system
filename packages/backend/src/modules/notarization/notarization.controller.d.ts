import { NotarizationService } from './notarization.service';
export declare class NotarizationController {
    private readonly notarizationService;
    constructor(notarizationService: NotarizationService);
    initiate(body: any): Promise<import("../../entities/notarization-request.entity").NotarizationRequestEntity>;
    recordVideo(id: string, body: {
        roomId?: string;
        videoSessionHash?: string;
    }): Promise<import("../../entities/notarization-request.entity").NotarizationRequestEntity>;
    sign(id: string, body: any): Promise<import("../../entities/notarization-request.entity").NotarizationRequestEntity>;
    mint(id: string, body: {
        ipfsCid?: string;
    }): Promise<import("../../entities/notarization-request.entity").NotarizationRequestEntity>;
    list(): Promise<import("../../entities/notarization-request.entity").NotarizationRequestEntity[]>;
    verifyByToken(tokenId: string): Promise<{
        source: string;
        tokenId: string;
        record: any;
        valid: boolean;
    }>;
    verifyByHash(docHash: string): Promise<{
        source: string;
        tokenId: string;
        valid: boolean;
        record: {
            docHash: string;
            videoSessionHash: string;
            ipfsCid: string;
            notaryDid: string;
            citizenDid: string;
            documentType: string;
            digitalTimestamp: Date;
            status: import("../../entities/notarization-request.entity").WorkflowState;
            legalReference: string;
        };
    }>;
    get(id: string): Promise<import("../../entities/notarization-request.entity").NotarizationRequestEntity>;
}
//# sourceMappingURL=notarization.controller.d.ts.map