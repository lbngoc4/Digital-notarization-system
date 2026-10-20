export declare class PKIService {
    private readonly logger;
    validateCASignature(signature: string, documentHash: string, signerInfo: {
        caProvider: string;
        notaryId: string;
    }): Promise<{
        valid: boolean;
        caProvider: string;
        signerName: string;
        validAt: string;
        certificateInfo: any;
    }>;
    generateMockCASignature(documentHash: string, notaryId: string): string;
}
//# sourceMappingURL=pki.service.d.ts.map