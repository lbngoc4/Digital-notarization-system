"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var DocumentService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.DocumentService = void 0;
const common_1 = require("@nestjs/common");
const sha256_1 = require("@noble/hashes/sha256");
const utils_1 = require("@noble/hashes/utils");
let DocumentService = DocumentService_1 = class DocumentService {
    constructor() {
        this.logger = new common_1.Logger(DocumentService_1.name);
    }
    async processDocument(fileBuffer, fileName) {
        const docHash = (0, utils_1.bytesToHex)((0, sha256_1.sha256)(fileBuffer));
        const mockCid = `Qm${(0, utils_1.bytesToHex)((0, sha256_1.sha256)(new TextEncoder().encode(docHash + fileName))).slice(0, 44)}`;
        this.logger.log(`Document processed: ${fileName} -> hash: ${docHash.slice(0, 16)}... CID: ${mockCid.slice(0, 16)}...`);
        return {
            docHash,
            ipfsCid: mockCid,
            encryptedSize: fileBuffer.length,
        };
    }
    async verifyDocumentHash(docHash, fileBuffer) {
        const computedHash = (0, utils_1.bytesToHex)((0, sha256_1.sha256)(fileBuffer));
        return computedHash === docHash;
    }
};
exports.DocumentService = DocumentService;
exports.DocumentService = DocumentService = DocumentService_1 = __decorate([
    (0, common_1.Injectable)()
], DocumentService);
//# sourceMappingURL=document.service.js.map