"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotarizationModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const notarization_request_entity_1 = require("../../entities/notarization-request.entity");
const notarization_service_1 = require("./notarization.service");
const notarization_controller_1 = require("./notarization.controller");
const blockchain_module_1 = require("../blockchain/blockchain.module");
const session_module_1 = require("../session/session.module");
const pki_module_1 = require("../pki/pki.module");
let NotarizationModule = class NotarizationModule {
};
exports.NotarizationModule = NotarizationModule;
exports.NotarizationModule = NotarizationModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([notarization_request_entity_1.NotarizationRequestEntity]),
            blockchain_module_1.BlockchainModule,
            session_module_1.SessionModule,
            pki_module_1.PKIModule,
        ],
        providers: [notarization_service_1.NotarizationService],
        controllers: [notarization_controller_1.NotarizationController],
        exports: [notarization_service_1.NotarizationService]
    })
], NotarizationModule);
//# sourceMappingURL=notarization.module.js.map