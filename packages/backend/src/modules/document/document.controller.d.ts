import { DocumentService } from './document.service';
export declare class DocumentController {
    private readonly documentService;
    constructor(documentService: DocumentService);
    uploadDocument(file: Express.Multer.File): Promise<{
        docHash: string;
        ipfsCid: string;
        encryptedSize: number;
    }>;
}
//# sourceMappingURL=document.controller.d.ts.map