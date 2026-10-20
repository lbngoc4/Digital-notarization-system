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
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotarizationRequestEntity = exports.WorkflowState = void 0;
const typeorm_1 = require("typeorm");
var WorkflowState;
(function (WorkflowState) {
    WorkflowState["INITIATED"] = "INITIATED";
    WorkflowState["VIDEO_VERIFIED"] = "VIDEO_VERIFIED";
    WorkflowState["SIGNED_CA"] = "SIGNED_CA";
    WorkflowState["NOTARIZED_MINTED"] = "NOTARIZED_MINTED";
    WorkflowState["REVOKED"] = "REVOKED";
})(WorkflowState || (exports.WorkflowState = WorkflowState = {}));
let NotarizationRequestEntity = class NotarizationRequestEntity {
};
exports.NotarizationRequestEntity = NotarizationRequestEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)('uuid'),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "onChainId", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "citizenDid", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "citizenAddress", void 0);
__decorate([
    (0, typeorm_1.Column)(),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "docHash", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "docName", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "documentType", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "ipfsCid", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', enum: WorkflowState, default: WorkflowState.INITIATED }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "state", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "videoSessionHash", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "videoRoomId", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "notaryAddress", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "notaryDid", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "caSignature", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "sbtTokenId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "zkpProofJson", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "publicSignals", void 0);
__decorate([
    (0, typeorm_1.Column)({ nullable: true }),
    __metadata("design:type", String)
], NotarizationRequestEntity.prototype, "citizenIdCommitmentHash", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)(),
    __metadata("design:type", Date)
], NotarizationRequestEntity.prototype, "createdAt", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)(),
    __metadata("design:type", Date)
], NotarizationRequestEntity.prototype, "updatedAt", void 0);
exports.NotarizationRequestEntity = NotarizationRequestEntity = __decorate([
    (0, typeorm_1.Entity)('notarization_requests')
], NotarizationRequestEntity);
//# sourceMappingURL=notarization-request.entity.js.map