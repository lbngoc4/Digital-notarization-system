import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ethers } from 'ethers';
import * as fs from 'fs';
import * as path from 'path';

// ABI fragments for the contracts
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

@Injectable()
export class BlockchainService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainService.name);
  private provider: ethers.JsonRpcProvider;
  private signer: ethers.Wallet;
  private workflowContract: ethers.Contract | null = null;
  private sbtContract: ethers.Contract | null = null;
  private deploymentInfo: any = null;
  
  constructor(private configService: ConfigService) {}
  
  async onModuleInit() {
    const rpcUrl = this.configService.get('hardhatRpcUrl');
    const privateKey = this.configService.get('privateKey');
    
    try {
      this.provider = new ethers.JsonRpcProvider(rpcUrl);
      this.signer = new ethers.Wallet(privateKey!, this.provider);
      
      // Try to load deployment info
      const deploymentPath = path.join(
        __dirname,
        '../../../../smart-contracts/deployments/localhost.json'
      );
      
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
    citizenDid: string,
    docHash: string,
    documentType: string,
    zkpProof: any,
  ): Promise<{ requestId: string; txHash: string }> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    
    const mockPubSignals: [bigint, bigint, bigint] = [
      BigInt(1), // isAbove18
      BigInt(zkpProof.publicSignals?.[1] || '12345678'),
      BigInt(new Date().getFullYear()),
    ];
    
    const mockPa: [bigint, bigint] = [BigInt(1), BigInt(2)];
    const mockPb: [[bigint, bigint], [bigint, bigint]] = [[BigInt(3), BigInt(4)], [BigInt(5), BigInt(6)]];
    const mockPc: [bigint, bigint] = [BigInt(7), BigInt(8)];
    
    const tx = await this.workflowContract.initiateRequest(
      citizenDid, docHash, documentType,
      mockPa, mockPb, mockPc, mockPubSignals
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
    const sigBytes = ethers.toUtf8Bytes(caSignature);
    const tx = await this.workflowContract.submitCASignature(BigInt(requestId), sigBytes, notaryDid);
    const receipt = await tx.wait();
    return receipt.hash;
  }
  
  async mintNotarization(requestId: string, ipfsCid: string, citizenDid: string): Promise<{ tokenId: string; txHash: string }> {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    const tx = await this.workflowContract.mintNotarization(BigInt(requestId), ipfsCid, citizenDid);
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
  
  async getRequest(requestId: string): Promise<any> {
    if (!this.workflowContract) return null;
    try {
      return await this.workflowContract.getRequest(BigInt(requestId));
    } catch { return null; }
  }
  
  async getSBTRecord(tokenId: string): Promise<any> {
    if (!this.sbtContract) return null;
    try {
      const [record, owner, locked] = await Promise.all([
        this.sbtContract.getRecord(BigInt(tokenId)),
        this.sbtContract.ownerOf(BigInt(tokenId)),
        this.sbtContract.locked(BigInt(tokenId)),
      ]);
      return { ...record, owner, locked, tokenId };
    } catch { return null; }
  }
  
  async getDeploymentInfo(): Promise<any> {
    return this.deploymentInfo;
  }
}
