import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';
import * as fs from 'fs';
import * as path from 'path';

// ABI fragments for the contracts
const WORKFLOW_ABI = [
  'function initiateRequest(address citizen, string citizenDid, bytes32 docHash, string documentType, uint[2] pA, uint[2][2] pB, uint[2] pC, uint[7] pubSignals) external returns (uint256)',
  'function recordVideoSession(uint256 requestId, bytes32 videoSessionHash, uint256 sessionStart, uint256 sessionEnd) external',
  'function submitCASignature(uint256 requestId, bytes caSignature, string notaryDid) external',
  'function mintNotarization(uint256 requestId, string ipfsCid) external returns (uint256)',
  'function revokeNotarization(uint256 requestId, string reason) external',
  'function activeRequestOf(bytes32 docHash) external view returns (uint256)',
  'function getRequest(uint256 requestId) external view returns (tuple(uint256 id, address citizenAddress, string citizenDid, bytes32 docHash, string documentType, bytes32 citizenIdCommitmentHash, uint8 state, uint256 createdAt, uint256 updatedAt, bytes32 videoSessionHash, uint256 videoSessionStart, uint256 videoSessionEnd, bytes caSignature, address notaryAddress, string notaryDid, uint256 sbtTokenId, string ipfsCid))',
  'event RequestInitiated(uint256 indexed requestId, address indexed citizen, bytes32 indexed docHash, string citizenDid)',
  'event NotarizationCompleted(uint256 indexed requestId, uint256 indexed tokenId, string citizenDid)',
];

const SBT_ABI = [
  'function getRecord(uint256 tokenId) external view returns (tuple(bytes32 docHash, bytes32 videoSessionHash, string ipfsCid, string notaryDid, bytes notarySignature, uint256 digitalTimestamp, uint256 blockNumber, uint8 status, string citizenDid, string documentType))',
  'function LEGAL_REFERENCE() external view returns (string)',
  'function ownerOf(uint256 tokenId) external view returns (address)',
  'function locked(uint256 tokenId) external view returns (bool)',
  'function totalSupply() external view returns (uint256)',
  'event NotarizationMinted(uint256 indexed tokenId, address indexed recipient, bytes32 indexed docHash, uint256 timestamp)',
];

@Injectable()
export class BlockchainService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainService.name);
  private provider: ethers.JsonRpcProvider;
  private signer: ethers.NonceManager;
  private workflowContract: ethers.Contract | null = null;
  private sbtContract: ethers.Contract | null = null;
  private deploymentInfo: any = null;
  
  constructor(private configService: ConfigService) {}
  
  async onModuleInit() {
    const rpcUrl = this.configService.get('hardhatRpcUrl');
    const privateKey = this.configService.get('privateKey');
    
    try {
      this.provider = new ethers.JsonRpcProvider(rpcUrl);
      // NonceManager tracks nonces locally: avoids "nonce has already been used" on back-to-back txs
      this.signer = new ethers.NonceManager(new ethers.Wallet(privateKey!, this.provider));
      
      // Try to load deployment info
      const deploymentPath =
        process.env.DEPLOYMENT_FILE ||
        path.join(__dirname, '../../../../smart-contracts/deployments/localhost.json');
      
      if (fs.existsSync(deploymentPath)) {
        this.deploymentInfo = JSON.parse(fs.readFileSync(deploymentPath, 'utf-8'));
        const { NotarizationWorkflow, NotarizationSBT } = this.deploymentInfo.contracts;
        
        this.workflowContract = new ethers.Contract(NotarizationWorkflow, WORKFLOW_ABI, this.signer);
        this.sbtContract = new ethers.Contract(NotarizationSBT, SBT_ABI, this.signer);
        this.logger.log(`Connected to contracts on Hardhat node`);
        this.logger.log(`Workflow: ${NotarizationWorkflow}`);
        this.logger.log(`SBT: ${NotarizationSBT}`);
      } else {
        this.logger.warn('Deployment info not found. Run: npm run contracts:deploy');
      }
    } catch (error: any) {
      this.logger.warn(`Blockchain connection failed: ${error.message}. Running in offline mode.`);
    }
  }
  
  get isConnected(): boolean {
    return this.workflowContract !== null;
  }
  
  async initiateRequest(
    citizenAddress: string,
    citizenDid: string,
    docHash: string,
    documentType: string,
    proof: { pA: [bigint, bigint]; pB: [[bigint, bigint], [bigint, bigint]]; pC: [bigint, bigint]; pubSignals: bigint[] },
  ): Promise<{ requestId: string; txHash: string }> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');

    // The relayer pays the gas; the proof is bound to citizenAddress, which becomes the SBT owner.
    const tx = await this.workflowContract.initiateRequest(
      citizenAddress, citizenDid, docHash, documentType,
      proof.pA, proof.pB, proof.pC, proof.pubSignals
    );
    const receipt = await tx.wait();
    
    // Extract requestId from event
    const event = receipt.logs.find((log: any) => {
      try {
        const parsed = this.workflowContract!.interface.parseLog(log);
        return parsed?.name === 'RequestInitiated';
      } catch { return false; }
    });
    
    let requestId = '0';
    if (event) {
      const parsed = this.workflowContract.interface.parseLog(event);
      requestId = parsed!.args[0].toString();
    }
    
    return { requestId, txHash: receipt.hash };
  }
  
  async recordVideoSession(
    requestId: string,
    videoSessionHash: string,
    sessionStart: number,
    sessionEnd: number,
  ): Promise<string> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    const tx = await this.workflowContract.recordVideoSession(
      BigInt(requestId), videoSessionHash, BigInt(sessionStart), BigInt(sessionEnd)
    );
    const receipt = await tx.wait();
    return receipt.hash;
  }
  
  async submitCASignature(requestId: string, caSignature: string, notaryDid: string): Promise<string> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    const sigBytes = ethers.getBytes(caSignature.startsWith('0x') ? caSignature : '0x' + caSignature);
    const tx = await this.workflowContract.submitCASignature(BigInt(requestId), sigBytes, notaryDid);
    const receipt = await tx.wait();
    return receipt.hash;
  }
  
  async mintNotarization(requestId: string, ipfsCid: string): Promise<{ tokenId: string; txHash: string }> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    const tx = await this.workflowContract.mintNotarization(BigInt(requestId), ipfsCid);
    const receipt = await tx.wait();
    
    let tokenId = '0';
    const mintEvent = receipt.logs.find((log: any) => {
      try {
        const parsed = this.sbtContract!.interface.parseLog(log);
        return parsed?.name === 'NotarizationMinted';
      } catch { return false; }
    });
    
    if (mintEvent) {
      const parsed = this.sbtContract!.interface.parseLog(mintEvent);
      tokenId = parsed!.args[0].toString();
    }
    
    return { tokenId, txHash: receipt.hash };
  }
  
  /** Throws if the node cannot be reached (so callers can tell "unreachable" from "no such request"). */
  async assertReachable(): Promise<void> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    await this.provider.getBlockNumber();
  }

  /** Every request ever created on the workflow contract (from RequestInitiated events). */
  async listRequestEvents(fromBlock = 0): Promise<{ requestId: string; docHash: string }[]> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    const logs = await this.workflowContract.queryFilter(this.workflowContract.filters.RequestInitiated(), fromBlock);
    return logs.map((l: any) => ({ requestId: l.args[0].toString(), docHash: String(l.args[2]).toLowerCase() }));
  }

  async getRequest(requestId: string): Promise<any> {
    if (!this.workflowContract) return null;
    try {
      return await this.workflowContract.getRequest(BigInt(requestId));
    } catch { return null; }
  }
  
  async getSBTRecord(tokenId: string): Promise<any> {
    if (!this.sbtContract) return null;
    try {
      const [record, owner, locked, legalReference] = await Promise.all([
        this.sbtContract.getRecord(BigInt(tokenId)),
        this.sbtContract.ownerOf(BigInt(tokenId)),
        this.sbtContract.locked(BigInt(tokenId)),
        this.sbtContract.LEGAL_REFERENCE(),
      ]);
      // Plain JSON-safe object (ethers Results contain BigInt, which JSON cannot serialize)
      return {
        docHash: record.docHash,
        videoSessionHash: record.videoSessionHash,
        ipfsCid: record.ipfsCid,
        notaryDid: record.notaryDid,
        notarySignature: record.notarySignature,
        digitalTimestamp: record.digitalTimestamp.toString(),
        blockNumber: record.blockNumber.toString(),
        status: ['ACTIVE', 'REVOKED', 'EXPIRED'][Number(record.status)] ?? String(record.status),
        citizenDid: record.citizenDid,
        documentType: record.documentType,
        legalReference,
        owner,
        locked,
        tokenId,
      };
    } catch { return null; }
  }
  
  async getDeploymentInfo(): Promise<any> {
    return this.deploymentInfo;
  }
}
