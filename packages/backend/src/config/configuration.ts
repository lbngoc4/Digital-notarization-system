import { HARDHAT_DEV_KEY, developmentSecret, isProduction } from './security';

export default () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  chainId: parseInt(process.env.CHAIN_ID || '31337', 10),
  // Development only: allow requests to be processed without the blockchain (no real certificate is issued)
  allowOffline: process.env.OFFLINE_MODE === 'true',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3002',
  mockBneidUrl: process.env.MOCK_BNEID_URL || process.env.MOCK_VNEID_URL || 'http://localhost:3001',
  hardhatRpcUrl: process.env.HARDHAT_RPC_URL || 'http://127.0.0.1:8545',
  // No default in production (startup refuses to run without it). Development falls back to the public Hardhat key.
  privateKey: process.env.PRIVATE_KEY || (isProduction() ? '' : HARDHAT_DEV_KEY),
  // First block to scan when looking for requests on chain (0 is fine for a local chain; use the deployment block elsewhere)
  workflowDeployBlock: parseInt(process.env.WORKFLOW_DEPLOY_BLOCK || '0', 10),
  contracts: {
    workflowAddress: process.env.NOTARIZATION_WORKFLOW_ADDRESS || '',
    sbtAddress: process.env.NOTARIZATION_SBT_ADDRESS || '',
    verifierAddress: process.env.ZKP_VERIFIER_ADDRESS || '',
  },
  // No default in production. Development uses a random per-process secret, never a published one.
  jwtSecret: process.env.JWT_SECRET || (isProduction() ? '' : developmentSecret()),
  video: {
    // Both parties must be connected together for at least this long before a session can be sealed
    minSessionSeconds: parseInt(process.env.MIN_VIDEO_SESSION_SECONDS || '10', 10),
    recordingsDir: process.env.RECORDINGS_DIR || './recordings',
    maxChunkBytes: parseInt(process.env.MAX_CHUNK_BYTES || String(20 * 1024 * 1024), 10),
  },
  storage: {
    dir: process.env.STORAGE_DIR || './storage',
    // 64 hex chars. Required in production; development generates one next to the data.
    masterKey: process.env.STORAGE_MASTER_KEY || '',
    requireMasterKey: isProduction(),
    // Kubo HTTP API (for example http://127.0.0.1:5001). Empty: objects stay in the local content-addressed store.
    ipfsApiUrl: process.env.IPFS_API_URL || '',
  },
  database: {
    type: 'sqlite' as const,
    database: process.env.DB_DATABASE || './notarization.db',
  },
});
