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
exports.NotarizationController = void 0;
const common_1 = require("@nestjs/common");
const notarization_service_1 = require("./notarization.service");
let NotarizationController = class NotarizationController {
    constructor(notarizationService) {
        this.notarizationService = notarizationService;
    }
    async initiate(body) {
        return this.notarizationService.initiateRequest(body);
    }
    async recordVideo(id, body) {
        return this.notarizationService.recordVideoSession(id, body.roomId, body.videoSessionHash);
    }
    async sign(id, body) {
        return this.notarizationService.submitSignature(id, body);
    }
    async mint(id, body) {
        return this.notarizationService.mintNotarization(id, body.ipfsCid);
    }
    async list() {
        return this.notarizationService.listRequests();
    }
    async verifyByToken(tokenId) {
        return this.notarizationService.verifyByTokenId(tokenId);
    }
    async verifyByHash(docHash) {
        return this.notarizationService.verifyByDocHash(docHash);
    }
    async get(id) {
        return this.notarizationService.getRequest(id);
    }
};
exports.NotarizationController = NotarizationController;
__decorate([
    (0, common_1.Post)('initiate'),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "initiate", null);
__decorate([
    (0, common_1.Post)(':id/video-session'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "recordVideo", null);
__decorate([
    (0, common_1.Post)(':id/sign'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "sign", null);
__decorate([
    (0, common_1.Post)(':id/mint'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "mint", null);
__decorate([
    (0, common_1.Get)('list'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('verify/:tokenId'),
    __param(0, (0, common_1.Param)('tokenId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "verifyByToken", null);
__decorate([
    (0, common_1.Get)('verify/hash/:docHash'),
    __param(0, (0, common_1.Param)('docHash')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "verifyByHash", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], NotarizationController.prototype, "get", null);
exports.NotarizationController = NotarizationController = __decorate([
    (0, common_1.Controller)('notarization'),
    __metadata("design:paramtypes", [notarization_service_1.NotarizationService])
], NotarizationController);
//# sourceMappingURL=notarization.controller.js.map