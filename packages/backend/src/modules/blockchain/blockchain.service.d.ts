import { OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
export declare class BlockchainService implements OnModuleInit {
    private configService;
    private readonly logger;
    private provider;
    private signer;
    private workflowContract;
    private sbtContract;
    private deploymentInfo;
    constructor(configService: ConfigService);
    onModuleInit(): Promise<void>;
    get isConnected(): boolean;
    initiateRequest(citizenDid: string, docHash: string, documentType: string, zkpProof: any): Promise<{
        requestId: string;
        txHash: string;
    }>;
    recordVideoSession(requestId: string, videoSessionHash: string, sessionStart: number, sessionEnd: number): Promise<string>;
    submitCASignature(requestId: string, caSignature: string, notaryDid: string): Promise<string>;
    mintNotarization(requestId: string, ipfsCid: string, citizenDid: string): Promise<{
        tokenId: string;
        txHash: string;
    }>;
    getRequest(requestId: string): Promise<any>;
    getSBTRecord(tokenId: string): Promise<any>;
    getDeploymentInfo(): Promise<any>;
}
//# sourceMappingURL=blockchain.service.d.ts.map