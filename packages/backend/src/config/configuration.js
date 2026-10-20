"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.default = () => ({
    port: parseInt(process.env.PORT || '3000', 10),
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3002',
    mockVneidUrl: process.env.MOCK_VNEID_URL || 'http://localhost:3001',
    hardhatRpcUrl: process.env.HARDHAT_RPC_URL || 'http://127.0.0.1:8545',
    privateKey: process.env.PRIVATE_KEY || '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80',
    contracts: {
        workflowAddress: process.env.NOTARIZATION_WORKFLOW_ADDRESS || '',
        sbtAddress: process.env.NOTARIZATION_SBT_ADDRESS || '',
        verifierAddress: process.env.ZKP_VERIFIER_ADDRESS || '',
    },
    jwtSecret: process.env.JWT_SECRET || 'vneid-notarization-secret-2024',
    ipfsEnabled: process.env.IPFS_ENABLED === 'true',
    database: {
        type: 'sqlite',
        database: process.env.DB_DATABASE || './notarization.db',
    },
});
//# sourceMappingURL=configuration.js.map