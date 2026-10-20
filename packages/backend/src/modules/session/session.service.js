"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SessionService = void 0;
const common_1 = require("@nestjs/common");
const sha256_1 = require("@noble/hashes/sha256");
const utils_1 = require("@noble/hashes/utils");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const session_entity_1 = require("../../entities/session.entity");
let SessionService = class SessionService {
    constructor(sessionRepo) {
        this.sessionRepo = sessionRepo;
    }
    async createSession(roomId, requestId) {
        const session = this.sessionRepo.create({ roomId, requestId, isActive: true, startedAt: new Date() });
        return this.sessionRepo.save(session);
    }
    async addChunkHash(roomId, chunkHash) {
        const session = await this.sessionRepo.findOne({ where: { roomId } });
        if (!session)
            return;
        const hashes = session.chunkHashes ? JSON.parse(session.chunkHashes) : [];
        hashes.push(chunkHash);
        session.chunkHashes = JSON.stringify(hashes);
        await this.sessionRepo.save(session);
    }
    async sealSession(roomId) {
        const session = await this.sessionRepo.findOne({ where: { roomId } });
        if (!session)
            throw new Error('Session not found');
        const chunkHashes = session.chunkHashes ? JSON.parse(session.chunkHashes) : [];
        let videoSessionHash;
        if (chunkHashes.length === 0) {
            const metaStr = `${roomId}:${session.startedAt?.toISOString()}:${new Date().toISOString()}`;
            videoSessionHash = (0, utils_1.bytesToHex)((0, sha256_1.sha256)(new TextEncoder().encode(metaStr)));
        }
        else {
            let combined = chunkHashes.join('');
            videoSessionHash = (0, utils_1.bytesToHex)((0, sha256_1.sha256)(new TextEncoder().encode(combined)));
        }
        session.videoSessionHash = videoSessionHash;
        session.isActive = false;
        session.endedAt = new Date();
        const saved = await this.sessionRepo.save(session);
        return { videoSessionHash, sessionEntity: saved };
    }
    async getSession(roomId) {
        return this.sessionRepo.findOne({ where: { roomId } });
    }
};
exports.SessionService = SessionService;
exports.SessionService = SessionService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(session_entity_1.SessionEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], SessionService);
//# sourceMappingURL=session.service.js.map