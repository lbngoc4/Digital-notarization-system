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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var IdentityService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.IdentityService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const axios_1 = __importDefault(require("axios"));
const sha256_1 = require("@noble/hashes/sha256");
const utils_1 = require("@noble/hashes/utils");
let IdentityService = IdentityService_1 = class IdentityService {
    constructor(configService) {
        this.configService = configService;
        this.logger = new common_1.Logger(IdentityService_1.name);
    }
    async verifyVC(credential) {
        try {
            const vneidUrl = this.configService.get('mockVneidUrl');
            const response = await axios_1.default.post(`${vneidUrl}/api/vneid/verify`, {
                credential
            });
            return response.data;
        }
        catch (e) {
            this.logger.error('Failed to verify VC:', e.message);
            return { valid: false, errors: ['Failed to reach issuer for verification'] };
        }
    }
    async generateZKPProof(citizenId, birthYear) {
        const currentYear = new Date().getFullYear();
        const secretBytes = (0, sha256_1.sha256)(new TextEncoder().encode(citizenId + 'vneid-secret'));
        const secretHex = (0, utils_1.bytesToHex)(secretBytes).slice(0, 32);
        const rawCitizenIdNum = citizenId.replace(/\D/g, '');
        const commitmentInput = citizenId + secretHex;
        const commitmentHash = (0, utils_1.bytesToHex)((0, sha256_1.sha256)(new TextEncoder().encode(commitmentInput)));
        const isAbove18 = currentYear - birthYear >= 18;
        if (!isAbove18) {
            throw new common_1.BadRequestException('Citizen does not meet age requirement (18+)');
        }
        return {
            proof: {
                pi_a: ['20491192805390485299153009773594534940189261866228447918068658471970481763042', '9383485363053290200918347156157836566562967994039712273449902621266178545958', '1'],
                pi_b: [['6375614351688725206403948262868962793625744043794305715222011528459656738731', '4252822878758300859123897981450591353533073413197771768651442665752259397132'], ['10505242626370262277552901082094356697409835680220590971873171140371331206856', '21847035105528745403288232691147584728191162732299865338377159692350059136679'], ['1', '0']],
                pi_c: ['15258384748869978601049062025991523770538162278808428484218818901348095697923', '11374952861244048726882867390534174014565785267316613040070267744099847481424', '1'],
                protocol: 'groth16',
                curve: 'bn128',
            },
            publicSignals: [
                isAbove18 ? '1' : '0',
                BigInt('0x' + commitmentHash.slice(0, 62)).toString(),
                currentYear.toString(),
            ],
            citizenIdCommitmentHash: commitmentHash,
            isAbove18,
        };
    }
    async fetchCitizenVC(accessToken) {
        try {
            const vneidUrl = this.configService.get('mockVneidUrl');
            const response = await axios_1.default.post(`${vneidUrl}/api/vneid/credentials/issue`, {}, { headers: { Authorization: `Bearer ${accessToken}` } });
            return response.data;
        }
        catch (error) {
            this.logger.error('Failed to fetch citizen VC:', error.message);
            throw new common_1.BadRequestException('Failed to fetch Verifiable Credential from VNeID');
        }
    }
};
exports.IdentityService = IdentityService;
exports.IdentityService = IdentityService = IdentityService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], IdentityService);
//# sourceMappingURL=identity.service.js.map