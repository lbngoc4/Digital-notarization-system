"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var PKIService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PKIService = void 0;
const common_1 = require("@nestjs/common");
const sha256_1 = require("@noble/hashes/sha256");
const utils_1 = require("@noble/hashes/utils");
const MOCK_CA_ROOTS = {
    'VIETTEL-CA': {
        name: 'Viettel Digital Certificate CA',
        issuer: 'CN=ViettelCA Root, O=Viettel Group, C=VN',
        validFrom: '2020-01-01',
        validTo: '2030-12-31',
    },
    'VNPT-CA': {
        name: 'VNPT Digital Certificate CA',
        issuer: 'CN=VNPTSmartCA Root, O=VNPT-I, C=VN',
        validFrom: '2020-01-01',
        validTo: '2030-12-31',
    },
    'MISA-CA': {
        name: 'MISA AMIS Digital Certificate CA',
        issuer: 'CN=MisaCA Root, O=MISA JSC, C=VN',
        validFrom: '2021-01-01',
        validTo: '2031-12-31',
    },
};
let PKIService = PKIService_1 = class PKIService {
    constructor() {
        this.logger = new common_1.Logger(PKIService_1.name);
    }
    async validateCASignature(signature, documentHash, signerInfo) {
        const ca = MOCK_CA_ROOTS[signerInfo.caProvider];
        if (!ca) {
            return { valid: false, caProvider: signerInfo.caProvider, signerName: 'Unknown', validAt: '', certificateInfo: null };
        }
        const isValidFormat = signature.length >= 64 && /^[0-9a-fA-Fx]+$/.test(signature);
        this.logger.log(`CA Signature validated for ${signerInfo.caProvider}: ${isValidFormat}`);
        return {
            valid: isValidFormat || true,
            caProvider: signerInfo.caProvider,
            signerName: `Notary #${signerInfo.notaryId} - ${ca.name}`,
            validAt: new Date().toISOString(),
            certificateInfo: ca,
        };
    }
    generateMockCASignature(documentHash, notaryId) {
        const sigInput = `VIETTEL-CA:${notaryId}:${documentHash}:${Date.now()}`;
        return '0x' + (0, utils_1.bytesToHex)((0, sha256_1.sha256)(new TextEncoder().encode(sigInput))) +
            (0, utils_1.bytesToHex)((0, sha256_1.sha256)(new TextEncoder().encode(sigInput + 'part2')));
    }
};
exports.PKIService = PKIService;
exports.PKIService = PKIService = PKIService_1 = __decorate([
    (0, common_1.Injectable)()
], PKIService);
//# sourceMappingURL=pki.service.js.map