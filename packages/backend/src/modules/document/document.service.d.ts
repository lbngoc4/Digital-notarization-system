export declare class DocumentService {
    private readonly logger;
    processDocument(fileBuffer: Buffer, fileName: string): Promise<{
        docHash: string;
        ipfsCid: string;
        encryptedSize: number;
    }>;
    verifyDocumentHash(docHash: string, fileBuffer: Buffer): Promise<boolean>;
}
//# sourceMappingURL=document.service.d.ts.map