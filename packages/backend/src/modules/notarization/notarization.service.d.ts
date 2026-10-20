import { Repository } from 'typeorm';
import { NotarizationRequestEntity, WorkflowState } from '../../entities/notarization-request.entity';
import { BlockchainService } from '../blockchain/blockchain.service';
import { SessionService } from '../session/session.service';
import { PKIService } from '../pki/pki.service';
export declare class NotarizationService {
    private requestRepo;
    private blockchainService;
    private sessionService;
    private pkiService;
    private readonly logger;
    constructor(requestRepo: Repository<NotarizationRequestEntity>, blockchainService: BlockchainService, sessionService: SessionService, pkiService: PKIService);
    initiateRequest(data: {
        citizenDid: string;
        citizenAddress: string;
        docHash: string;
        docName: string;
        documentType: string;
        zkpProof: any;
    }): Promise<NotarizationRequestEntity>;
    recordVideoSession(id: string, roomId?: string, directHash?: string): Promise<NotarizationRequestEntity>;
    submitSignature(id: string, data: {
        signature: string;
        notaryDid: string;
        notaryAddress: string;
        caProvider: string;
        notaryId: string;
    }): Promise<NotarizationRequestEntity>;
    mintNotarization(id: string, ipfsCid?: string): Promise<NotarizationRequestEntity>;
    getRequest(id: string): Promise<NotarizationRequestEntity>;
    listRequests(): Promise<NotarizationRequestEntity[]>;
    verifyByTokenId(tokenId: string): Promise<{
        source: string;
        tokenId: string;
        record: any;
        valid: boolean;
    }>;
    verifyByDocHash(docHash: string): Promise<{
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
            status: WorkflowState;
            legalReference: string;
        };
    }>;
}
//# sourceMappingURL=notarization.service.d.ts.map