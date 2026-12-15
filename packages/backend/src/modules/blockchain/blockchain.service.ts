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
  'function registerProfile(bytes32 profileId, string name, bytes32 profileHash, tuple(bytes32 role, uint8 min, uint8 max)[] roles, bool sequential, bool partySignatures, uint64 maxValidity, uint8 channels, bool sealedRecord, uint32 minNotice) external',
  'function getProfile(bytes32 profileId) external view returns (tuple(string name, bytes32 hash, bool registered, bool active, bool sequential, bool partySignatures, uint64 maxValidity, uint8 channels, bool sealedRecord, uint32 minNotice, tuple(bytes32 role, uint8 min, uint8 max)[] roles))',
  'function initiateCase(bytes32 profileId, bytes32 docHash, bytes32 assetKey, uint8 channel, uint64 expiresAt, tuple(address wallet, bytes32 role)[] invitees, string openerDid, tuple(uint[2] pA, uint[2][2] pB, uint[2] pC, uint[7] pubSignals) proof) external returns (uint256)',
  'function joinCase(uint256 requestId, address wallet, string did, tuple(uint[2] pA, uint[2][2] pB, uint[2] pC, uint[7] pubSignals) proof) external',
  'function submitPartySignature(uint256 requestId, uint256 partyIndex, bytes signature) external',
  'function caseInfo(uint256 requestId) external view returns (bytes32 profileId, bytes32 profileHash, uint64 expiresAt, uint8 channel, uint64 noticeEnd, uint8 partyCount, uint8 joinedCount, uint8 signedCount, bool partySignaturesRequired, bytes32 partiesRoot)',
  'function getParties(uint256 requestId) external view returns (tuple(address wallet, bytes32 role, bytes32 commitment, bool joined, uint64 joinedAt, uint64 signedAt, string did)[])',
  'function isValid(uint256 requestId) external view returns (bool)',
  'function eip712Domain() external view returns (bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)',
  'function hasRole(bytes32 role, address account) external view returns (bool)',
  'function paused() external view returns (bool)',
  'function pause() external',
  'function unpause() external',
  'function addNotary(address notary) external',
  'function removeNotary(address notary) external',
  'function setProfileActive(bytes32 profileId, bool active) external',
  'event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender)',
  'event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender)',
  'error BadProfileId()',
  'error ProfileAlreadyRegistered()',
  'error EmptyProfileHash()',
  'error BadProfileName()',
  'error BadRoleCount()',
  'error EmptyRole()',
  'error BadRoleBounds()',
  'error DuplicateRole()',
  'error UnknownProfile()',
  'error ProfileIsNotActive()',
  'error BadPartyCount()',
  'error ExpiryInThePast()',
  'error ValidityTooLong()',
  'error ZeroParty()',
  'error DuplicateParty()',
  'error RoleNotInProfile()',
  'error PartiesOutOfRoleOrder()',
  'error WrongNumberOfPartiesForARole()',
  'error RequestExpired()',
  'error NotAnInvitedParty()',
  'error PartyAlreadyJoined()',
  'error SamePersonAlreadyInThisCase()',
  'error ThisProfileHasNoPartySignatures()',
  'error NoSuchParty()',
  'error PartyAlreadySigned()',
  'error NotThisPartysTurn()',
  'error SignatureIsNotFromThisParty()',
  'error NotAllPartiesHaveJoined()',
  'error NotAllPartiesHaveSigned()',
  'error AssetAlreadyInUse()',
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

/** A readable reason for a failed contract call: decoded custom error, revert string, or the short message. */
export function chainErrorMessage(err: any): string {
  const name = err?.revert?.name;
  if (name) return String(name).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase();
  return err?.reason || err?.shortMessage || err?.message || 'unknown error';
}

const ANCHOR_ABI = [
  'function anchorBatch(bytes32 root, uint32 count) external returns (uint256)',
  'function getBatch(uint256 batchId) external view returns (tuple(bytes32 root, uint32 count, uint64 anchoredAt))',
  'event BatchAnchored(uint256 indexed batchId, bytes32 root, uint32 count)',
];

@Injectable()
export class BlockchainService implements OnModuleInit {
  private readonly logger = new Logger(BlockchainService.name);
  private provider: ethers.JsonRpcProvider;
  private signer: ethers.NonceManager;
  private workflowContract: ethers.Contract | null = null;
  private sbtContract: ethers.Contract | null = null;
  private anchorContract: ethers.Contract | null = null;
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
        const anchorAddress = this.deploymentInfo.contracts.CertificationAnchor;
        if (anchorAddress) this.anchorContract = new ethers.Contract(anchorAddress, ANCHOR_ABI, this.signer);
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
  
  // ---- profiles and multi-party cases ---------------------------------------------------------

  private requireWorkflow(): ethers.Contract {
    if (!this.workflowContract) throw new Error('Blockchain not connected');
    return this.workflowContract;
  }

  private requestIdOf(receipt: any): string {
    const wf = this.requireWorkflow();
    for (const log of receipt.logs) {
      try {
        const parsed = wf.interface.parseLog(log);
        if (parsed?.name === 'RequestInitiated') return parsed.args[0].toString();
      } catch { /* not ours */ }
    }
    throw new Error('RequestInitiated event not found');
  }

  /** The profile as registered on-chain, or null when it is not registered. */
  async getProfile(profileId: string): Promise<{ name: string; hash: string; active: boolean; sequential: boolean; partySignatures: boolean; maxValidity: bigint; channels: number; sealedRecord: boolean; minNotice: number } | null> {
    const wf = this.requireWorkflow();
    try {
      const p = await wf.getProfile(profileId);
      return { name: p.name, hash: p.hash, active: p.active, sequential: p.sequential, partySignatures: p.partySignatures, maxValidity: p.maxValidity, channels: Number(p.channels), sealedRecord: p.sealedRecord, minNotice: Number(p.minNotice) };
    } catch (err: any) {
      if (err.revert?.name === 'UnknownProfile') return null;
      throw err;
    }
  }

  /** True when the relayer key may register profiles. */
  async relayerIsAdmin(): Promise<boolean> {
    const wf = this.requireWorkflow();
    return wf.hasRole(ethers.id('ADMIN_ROLE'), await this.signer.getAddress());
  }

  async relayerAddress(): Promise<string> {
    return this.signer.getAddress();
  }

  async isPaused(): Promise<boolean> {
    return this.requireWorkflow().paused();
  }

  async setPaused(paused: boolean): Promise<string> {
    const wf = this.requireWorkflow();
    const tx = paused ? await wf.pause() : await wf.unpause();
    return (await tx.wait()).hash;
  }

  async hasNotaryRole(address: string): Promise<boolean> {
    return this.requireWorkflow().hasRole(ethers.id('NOTARY_ROLE'), address);
  }

  async setNotary(address: string, on: boolean): Promise<string> {
    const wf = this.requireWorkflow();
    const tx = on ? await wf.addNotary(address) : await wf.removeNotary(address);
    return (await tx.wait()).hash;
  }

  /** Every address that holds NOTARY_ROLE now, rebuilt from the role events (the contract does not enumerate). */
  async listNotaryWallets(fromBlock = 0): Promise<string[]> {
    const wf = this.requireWorkflow();
    const role = ethers.id('NOTARY_ROLE');
    const granted = await wf.queryFilter(wf.filters.RoleGranted(role), fromBlock);
    const revoked = await wf.queryFilter(wf.filters.RoleRevoked(role), fromBlock);
    const events = [...granted, ...revoked].sort((a: any, b: any) => a.blockNumber - b.blockNumber || a.index - b.index);
    const held = new Set<string>();
    for (const e of events as any[]) {
      const who = ethers.getAddress(String(e.args[1]));
      if (e.fragment.name === 'RoleGranted') held.add(who);
      else held.delete(who);
    }
    return [...held];
  }

  async setProfileActive(profileId: string, active: boolean): Promise<string> {
    const tx = await this.requireWorkflow().setProfileActive(profileId, active);
    return (await tx.wait()).hash;
  }

  /** True when the contract itself holds this request as revoked (state 4). */
  async isRevoked(requestId: string): Promise<boolean> {
    const r = await this.requireWorkflow().getRequest(BigInt(requestId));
    return Number(r.state) === 4;
  }

  async registerProfile(args: {
    profileId: string; name: string; hash: string; roles: { role: string; min: number; max: number }[];
    sequential: boolean; partySignatures: boolean; maxValidity: number; channels: number; sealedRecord: boolean; minNotice: number;
  }): Promise<string> {
    const tx = await this.requireWorkflow().registerProfile(args.profileId, args.name, args.hash, args.roles, args.sequential, args.partySignatures, args.maxValidity, args.channels, args.sealedRecord, args.minNotice);
    return (await tx.wait()).hash;
  }

  async initiateCase(args: {
    profileId: string; docHash: string; assetKey?: string; channel: number; expiresAt: number; invitees: { wallet: string; role: string }[];
    openerDid: string; proof: { pA: any; pB: any; pC: any; pubSignals: bigint[] };
  }): Promise<{ requestId: string; txHash: string }> {
    const tx = await this.requireWorkflow().initiateCase(args.profileId, args.docHash, args.assetKey ?? ethers.ZeroHash, args.channel, BigInt(args.expiresAt), args.invitees, args.openerDid, args.proof);
    const receipt = await tx.wait();
    return { requestId: this.requestIdOf(receipt), txHash: receipt.hash };
  }

  /** Cancel an open request (or revoke a minted one): frees the document and asset locks. Admin only. */
  async revokeRequest(requestId: string, reason: string): Promise<string> {
    const tx = await this.requireWorkflow().revokeNotarization(BigInt(requestId), reason);
    return (await tx.wait()).hash;
  }

  async joinCase(requestId: string, wallet: string, did: string, proof: { pA: any; pB: any; pC: any; pubSignals: bigint[] }): Promise<string> {
    const tx = await this.requireWorkflow().joinCase(BigInt(requestId), wallet, did, proof);
    return (await tx.wait()).hash;
  }

  async submitPartySignature(requestId: string, partyIndex: number, signature: string): Promise<string> {
    const tx = await this.requireWorkflow().submitPartySignature(BigInt(requestId), BigInt(partyIndex), signature);
    return (await tx.wait()).hash;
  }

  async getCaseInfo(requestId: string) {
    const i = await this.requireWorkflow().caseInfo(BigInt(requestId));
    return {
      profileId: i.profileId as string, profileHash: i.profileHash as string, expiresAt: Number(i.expiresAt), channel: Number(i.channel), noticeEnd: Number(i.noticeEnd),
      partyCount: Number(i.partyCount), joinedCount: Number(i.joinedCount), signedCount: Number(i.signedCount),
      partySignaturesRequired: i.partySignaturesRequired as boolean, partiesRoot: i.partiesRoot as string,
    };
  }

  /** The chain's own clock (timestamp of the latest block): what the contract compares a notice period with */
  async now(): Promise<number> {
    // Straight to the node: provider.getBlock() is answered from ethers' 250 ms cache, so a clock that has just moved
    // (a notice period that ended a moment ago) would still read as the old one.
    const b = await this.provider.send('eth_getBlockByNumber', ['latest', false]);
    return Number(BigInt(b.timestamp));
  }

  get anchorAvailable(): boolean {
    return this.anchorContract !== null;
  }

  /** Anchor the Merkle root of a batch of light certifications; returns the batch id. */
  async anchorBatch(root: string, count: number): Promise<{ batchId: number; txHash: string }> {
    if (!this.anchorContract) throw new Error('The anchoring contract is not deployed');
    const tx = await this.anchorContract.anchorBatch(root, count);
    const receipt = await tx.wait();
    for (const log of receipt.logs) {
      try {
        const parsed = this.anchorContract.interface.parseLog(log);
        if (parsed?.name === 'BatchAnchored') return { batchId: Number(parsed.args[0]), txHash: receipt.hash };
      } catch { /* not ours */ }
    }
    throw new Error('BatchAnchored event not found');
  }

  async getAnchorBatch(batchId: number): Promise<{ root: string; count: number; anchoredAt: number } | null> {
    if (!this.anchorContract) return null;
    try {
      const b = await this.anchorContract.getBatch(batchId);
      return { root: b.root as string, count: Number(b.count), anchoredAt: Number(b.anchoredAt) };
    } catch {
      return null;
    }
  }

  async isValid(requestId: string): Promise<boolean> {
    return this.requireWorkflow().isValid(BigInt(requestId));
  }

  /** The EIP-712 domain parties sign under (name, version, chain, verifying contract). */
  async getSigningDomain(): Promise<{ name: string; version: string; chainId: number; verifyingContract: string }> {
    const d = await this.requireWorkflow().eip712Domain();
    return { name: d.name, version: d.version, chainId: Number(d.chainId), verifyingContract: d.verifyingContract };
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
