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
var BlockchainService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.BlockchainService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const ethers_1 = require("ethers");
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const WORKFLOW_ABI = [
    'function initiateRequest(string citizenDid, string docHash, string documentType, uint[2] pA, uint[2][2] pB, uint[2] pC, uint[3] pubSignals) external returns (uint256)',
    'function recordVideoSession(uint256 requestId, string videoSessionHash, uint256 sessionStart, uint256 sessionEnd) external',
    'function submitCASignature(uint256 requestId, bytes caSignature, string notaryDid) external',
    'function mintNotarization(uint256 requestId, string ipfsCid, string citizenDid) external returns (uint256)',
    'function revokeNotarization(uint256 requestId, string reason) external',
    'function getRequest(uint256 requestId) external view returns (tuple(uint256 id, address citizenAddress, string citizenDid, string docHash, string documentType, bytes32 citizenIdCommitmentHash, uint8 state, uint256 createdAt, uint256 updatedAt, uint[2] zkpProofA, uint[2][2] zkpProofB, uint[2] zkpProofC, uint[3] zkpPublicSignals, string videoSessionHash, uint256 videoSessionStart, uint256 videoSessionEnd, bytes caSignature, address notaryAddress, string notaryDid, uint256 sbtTokenId, string ipfsCid))',
    'function setMockZKPMode(bool enabled) external',
    'event RequestInitiated(uint256 indexed requestId, string citizenDid, string docHash)',
    'event NotarizationCompleted(uint256 indexed requestId, uint256 indexed tokenId, string citizenDid)',
];
const SBT_ABI = [
    'function getRecord(uint256 tokenId) external view returns (tuple(string docHash, string videoSessionHash, string ipfsCid, string notaryDid, bytes notarySignature, uint256 digitalTimestamp, uint256 blockNumber, uint8 status, string citizenDid, string documentType, string legalReference))',
    'function ownerOf(uint256 tokenId) external view returns (address)',
    'function locked(uint256 tokenId) external view returns (bool)',
    'function totalSupply() external view returns (uint256)',
    'event NotarizationMinted(uint256 indexed tokenId, address indexed recipient, string docHash, uint256 timestamp)',
];
let BlockchainService = BlockchainService_1 = class BlockchainService {
    constructor(configService) {
        this.configService = configService;
        this.logger = new common_1.Logger(BlockchainService_1.name);
        this.workflowContract = null;
        this.sbtContract = null;
        this.deploymentInfo = null;
    }
    async onModuleInit() {
        const rpcUrl = this.configService.get('hardhatRpcUrl');
        const privateKey = this.configService.get('privateKey');
        try {
            this.provider = new ethers_1.ethers.JsonRpcProvider(rpcUrl);
            this.signer = new ethers_1.ethers.Wallet(privateKey, this.provider);
            const deploymentPath = path.join(__dirname, '../../../../smart-contracts/deployments/localhost.json');
            if (fs.existsSync(deploymentPath)) {
                this.deploymentInfo = JSON.parse(fs.readFileSync(deploymentPath, 'utf-8'));
                const { NotarizationWorkflow, NotarizationSBT } = this.deploymentInfo.contracts;
                this.workflowContract = new ethers_1.ethers.Contract(NotarizationWorkflow, WORKFLOW_ABI, this.signer);
                this.sbtContract = new ethers_1.ethers.Contract(NotarizationSBT, SBT_ABI, this.signer);
                this.logger.log(`Connected to contracts on Hardhat node`);
                this.logger.log(`Workflow: ${NotarizationWorkflow}`);
                this.logger.log(`SBT: ${NotarizationSBT}`);
            }
            else {
                this.logger.warn('Deployment info not found. Run: npm run contracts:deploy');
            }
        }
        catch (error) {
            this.logger.warn(`Blockchain connection failed: ${error.message}. Running in offline mode.`);
        }
    }
    get isConnected() {
        return this.workflowContract !== null;
    }
    async initiateRequest(citizenDid, docHash, documentType, zkpProof) {
        if (!this.workflowContract)
            throw new Error('Blockchain not connected');
        const mockPubSignals = [
            BigInt(1),
            BigInt(zkpProof.publicSignals?.[1] || '12345678'),
            BigInt(new Date().getFullYear()),
        ];
        const mockPa = [BigInt(1), BigInt(2)];
        const mockPb = [[BigInt(3), BigInt(4)], [BigInt(5), BigInt(6)]];
        const mockPc = [BigInt(7), BigInt(8)];
        const tx = await this.workflowContract.initiateRequest(citizenDid, docHash, documentType, mockPa, mockPb, mockPc, mockPubSignals);
        const receipt = await tx.wait();
        const event = receipt.logs.find((log) => {
            try {
                const parsed = this.workflowContract.interface.parseLog(log);
                return parsed?.name === 'RequestInitiated';
            }
            catch {
                return false;
            }
        });
        let requestId = '0';
        if (event) {
            const parsed = this.workflowContract.interface.parseLog(event);
            requestId = parsed.args[0].toString();
        }
        return { requestId, txHash: receipt.hash };
    }
    async recordVideoSession(requestId, videoSessionHash, sessionStart, sessionEnd) {
        if (!this.workflowContract)
            throw new Error('Blockchain not connected');
        const tx = await this.workflowContract.recordVideoSession(BigInt(requestId), videoSessionHash, BigInt(sessionStart), BigInt(sessionEnd));
        const receipt = await tx.wait();
        return receipt.hash;
    }
    async submitCASignature(requestId, caSignature, notaryDid) {
        if (!this.workflowContract)
            throw new Error('Blockchain not connected');
        const sigBytes = ethers_1.ethers.toUtf8Bytes(caSignature);
        const tx = await this.workflowContract.submitCASignature(BigInt(requestId), sigBytes, notaryDid);
        const receipt = await tx.wait();
        return receipt.hash;
    }
    async mintNotarization(requestId, ipfsCid, citizenDid) {
        if (!this.workflowContract)
            throw new Error('Blockchain not connected');
        const tx = await this.workflowContract.mintNotarization(BigInt(requestId), ipfsCid, citizenDid);
        const receipt = await tx.wait();
        let tokenId = '0';
        const mintEvent = receipt.logs.find((log) => {
            try {
                const parsed = this.sbtContract.interface.parseLog(log);
                return parsed?.name === 'NotarizationMinted';
            }
            catch {
                return false;
            }
        });
        if (mintEvent) {
            const parsed = this.sbtContract.interface.parseLog(mintEvent);
            tokenId = parsed.args[0].toString();
        }
        return { tokenId, txHash: receipt.hash };
    }
    async getRequest(requestId) {
        if (!this.workflowContract)
            return null;
        try {
            return await this.workflowContract.getRequest(BigInt(requestId));
        }
        catch {
            return null;
        }
    }
    async getSBTRecord(tokenId) {
        if (!this.sbtContract)
            return null;
        try {
            const [record, owner, locked] = await Promise.all([
                this.sbtContract.getRecord(BigInt(tokenId)),
                this.sbtContract.ownerOf(BigInt(tokenId)),
                this.sbtContract.locked(BigInt(tokenId)),
            ]);
            return { ...record, owner, locked, tokenId };
        }
        catch {
            return null;
        }
    }
    async getDeploymentInfo() {
        return this.deploymentInfo;
    }
};
exports.BlockchainService = BlockchainService;
exports.BlockchainService = BlockchainService = BlockchainService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], BlockchainService);
//# sourceMappingURL=blockchain.service.js.map