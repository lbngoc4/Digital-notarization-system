"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var NotarizationService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotarizationService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const notarization_request_entity_1 = require("../../entities/notarization-request.entity");
const blockchain_service_1 = require("../blockchain/blockchain.service");
const session_service_1 = require("../session/session.service");
const pki_service_1 = require("../pki/pki.service");
let NotarizationService = NotarizationService_1 = class NotarizationService {
    constructor(requestRepo, blockchainService, sessionService, pkiService) {
        this.requestRepo = requestRepo;
        this.blockchainService = blockchainService;
        this.sessionService = sessionService;
        this.pkiService = pkiService;
        this.logger = new common_1.Logger(NotarizationService_1.name);
    }
    async initiateRequest(data) {
        const request = this.requestRepo.create({
            citizenDid: data.citizenDid,
            citizenAddress: data.citizenAddress,
            docHash: data.docHash,
            docName: data.docName,
            documentType: data.documentType,
            zkpProofJson: JSON.stringify(data.zkpProof.proof),
            publicSignals: data.zkpProof.publicSignals.join(','),
            citizenIdCommitmentHash: data.zkpProof.citizenIdCommitmentHash,
            state: notarization_request_entity_1.WorkflowState.INITIATED,
        });
        const saved = await this.requestRepo.save(request);
        if (this.blockchainService.isConnected) {
            try {
                const { requestId } = await this.blockchainService.initiateRequest(data.citizenDid, data.docHash, data.documentType, data.zkpProof);
                saved.onChainId = requestId;
                await this.requestRepo.save(saved);
            }
            catch (err) {
                this.logger.error(`Blockchain initiate error: ${err.message}`);
            }
        }
        return saved;
    }
    async recordVideoSession(id, roomId, directHash) {
        const request = await this.requestRepo.findOne({ where: { id } });
        if (!request)
            throw new common_1.NotFoundException('Request not found');
        let videoSessionHash;
        if (directHash) {
            videoSessionHash = directHash;
        }
        else if (roomId) {
            try {
                const result = await this.sessionService.sealSession(roomId);
                videoSessionHash = result.videoSessionHash;
            }
            catch {
                const { sha256 } = await Promise.resolve().then(() => __importStar(require('@noble/hashes/sha256')));
                const { bytesToHex } = await Promise.resolve().then(() => __importStar(require('@noble/hashes/utils')));
                videoSessionHash = bytesToHex(sha256(new TextEncoder().encode(`session:${roomId}:${Date.now()}`)));
            }
        }
        else {
            videoSessionHash = '0x' + Date.now().toString(16).padStart(64, '0');
        }
        request.videoRoomId = roomId;
        request.videoSessionHash = videoSessionHash;
        request.state = notarization_request_entity_1.WorkflowState.VIDEO_VERIFIED;
        const saved = await this.requestRepo.save(request);
        if (this.blockchainService.isConnected && request.onChainId) {
            try {
                await this.blockchainService.recordVideoSession(request.onChainId, videoSessionHash, Date.now() - 300000, Date.now());
            }
            catch (err) {
                this.logger.error(`Blockchain record video error: ${err.message}`);
            }
        }
        return saved;
    }
    async submitSignature(id, data) {
        const request = await this.requestRepo.findOne({ where: { id } });
        if (!request)
            throw new common_1.NotFoundException('Request not found');
        if (request.state !== notarization_request_entity_1.WorkflowState.VIDEO_VERIFIED) {
            throw new common_1.BadRequestException('Invalid state transition to SIGNED_CA');
        }
        const valResult = await this.pkiService.validateCASignature(data.signature, request.docHash, {
            caProvider: data.caProvider,
            notaryId: data.notaryId,
        });
        if (!valResult.valid) {
            throw new common_1.BadRequestException('Invalid CA Signature');
        }
        request.caSignature = data.signature;
        request.notaryDid = data.notaryDid;
        request.notaryAddress = data.notaryAddress;
        request.state = notarization_request_entity_1.WorkflowState.SIGNED_CA;
        const saved = await this.requestRepo.save(request);
        if (this.blockchainService.isConnected && request.onChainId) {
            try {
                await this.blockchainService.submitCASignature(request.onChainId, data.signature, data.notaryDid);
            }
            catch (err) {
                this.logger.error(`Blockchain submit signature error: ${err.message}`);
            }
        }
        return saved;
    }
    async mintNotarization(id, ipfsCid) {
        const request = await this.requestRepo.findOne({ where: { id } });
        if (!request)
            throw new common_1.NotFoundException('Request not found');
        if (request.state !== notarization_request_entity_1.WorkflowState.SIGNED_CA) {
            throw new common_1.BadRequestException('Invalid state transition to MINTED');
        }
        request.ipfsCid = ipfsCid || request.ipfsCid || `Qm${id.replace(/-/g, '').slice(0, 44)}`;
        request.state = notarization_request_entity_1.WorkflowState.NOTARIZED_MINTED;
        if (this.blockchainService.isConnected && request.onChainId) {
            try {
                const { tokenId } = await this.blockchainService.mintNotarization(request.onChainId, request.ipfsCid, request.citizenDid);
                request.sbtTokenId = tokenId;
            }
            catch (err) {
                this.logger.error(`Blockchain mint error: ${err.message}`);
                request.sbtTokenId = Math.floor(Math.random() * 10000).toString();
            }
        }
        else {
            request.sbtTokenId = Math.floor(Math.random() * 10000).toString();
        }
        return this.requestRepo.save(request);
    }
    async getRequest(id) {
        const req = await this.requestRepo.findOne({ where: { id } });
        if (!req)
            throw new common_1.NotFoundException('Request not found');
        return req;
    }
    async listRequests() {
        return this.requestRepo.find({ order: { createdAt: 'DESC' } });
    }
    async verifyByTokenId(tokenId) {
        if (this.blockchainService.isConnected) {
            try {
                const record = await this.blockchainService.getSBTRecord(tokenId);
                if (record) {
                    return { source: 'blockchain', tokenId, record, valid: true };
                }
            }
            catch (err) {
                this.logger.warn(`On-chain lookup failed: ${err.message}`);
            }
        }
        const req = await this.requestRepo.findOne({ where: { sbtTokenId: tokenId } });
        if (!req)
            throw new common_1.NotFoundException(`No notarization found for token ID ${tokenId}`);
        return {
            source: 'database',
            tokenId,
            valid: req.state === notarization_request_entity_1.WorkflowState.NOTARIZED_MINTED,
            record: {
                docHash: req.docHash,
                videoSessionHash: req.videoSessionHash,
                ipfsCid: req.ipfsCid,
                notaryDid: req.notaryDid,
                citizenDid: req.citizenDid,
                documentType: req.documentType,
                digitalTimestamp: req.updatedAt,
                status: req.state,
                legalReference: 'Luật Công chứng 2024',
            },
        };
    }
    async verifyByDocHash(docHash) {
        const req = await this.requestRepo.findOne({ where: { docHash } });
        if (!req)
            throw new common_1.NotFoundException(`No notarization found for document hash ${docHash}`);
        return {
            source: 'database',
            tokenId: req.sbtTokenId,
            valid: req.state === notarization_request_entity_1.WorkflowState.NOTARIZED_MINTED,
            record: {
                docHash: req.docHash,
                videoSessionHash: req.videoSessionHash,
                ipfsCid: req.ipfsCid,
                notaryDid: req.notaryDid,
                citizenDid: req.citizenDid,
                documentType: req.documentType,
                digitalTimestamp: req.updatedAt,
                status: req.state,
                legalReference: 'Luật Công chứng 2024',
            },
        };
    }
};
exports.NotarizationService = NotarizationService;
exports.NotarizationService = NotarizationService = NotarizationService_1 = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(notarization_request_entity_1.NotarizationRequestEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        blockchain_service_1.BlockchainService,
        session_service_1.SessionService,
        pki_service_1.PKIService])
], NotarizationService);
//# sourceMappingURL=notarization.service.js.map