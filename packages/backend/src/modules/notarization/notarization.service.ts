import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotarizationRequestEntity, WorkflowState } from '../../entities/notarization-request.entity';
import { BlockchainService } from '../blockchain/blockchain.service';
import { SessionService } from '../session/session.service';
import { PKIService } from '../pki/pki.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class NotarizationService {
  private readonly logger = new Logger(NotarizationService.name);

  constructor(
    @InjectRepository(NotarizationRequestEntity)
    private requestRepo: Repository<NotarizationRequestEntity>,
    private blockchainService: BlockchainService,
    private sessionService: SessionService,
    private pkiService: PKIService,
  ) {}

  async initiateRequest(data: {
    citizenDid: string;
    citizenAddress: string;
    docHash: string;
    docName: string;
    documentType: string;
    zkpProof: any;
  }) {
    // 1. Create local DB record
    const request = this.requestRepo.create({
      citizenDid: data.citizenDid,
      citizenAddress: data.citizenAddress,
      docHash: data.docHash,
      docName: data.docName,
      documentType: data.documentType,
      zkpProofJson: JSON.stringify(data.zkpProof.proof),
      publicSignals: data.zkpProof.publicSignals.join(','),
      citizenIdCommitmentHash: data.zkpProof.citizenIdCommitmentHash,
      state: WorkflowState.INITIATED,
    });
    
    const saved = await this.requestRepo.save(request);

    // 2. Submit to blockchain if connected
    if (this.blockchainService.isConnected) {
      try {
        const { requestId } = await this.blockchainService.initiateRequest(
          data.citizenDid,
          data.docHash,
          data.documentType,
          data.zkpProof
        );
        saved.onChainId = requestId;
        await this.requestRepo.save(saved);
      } catch (err: any) {
        this.logger.error(`Blockchain initiate error: ${err.message}`);
        // Fallback or leave onChainId null
      }
    }

    return saved;
  }

  async recordVideoSession(id: string, roomId?: string, directHash?: string) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');

    let videoSessionHash: string;
    if (directHash) {
      // Hash provided directly from client (video ended before session was sealed)
      videoSessionHash = directHash;
    } else if (roomId) {
      // Seal the room session to get hash
      try {
        const result = await this.sessionService.sealSession(roomId);
        videoSessionHash = result.videoSessionHash;
      } catch {
        // Session may not exist yet — generate hash from roomId
        const { sha256 } = await import('@noble/hashes/sha256');
        const { bytesToHex } = await import('@noble/hashes/utils');
        videoSessionHash = bytesToHex(sha256(new TextEncoder().encode(`session:${roomId}:${Date.now()}`)));
      }
    } else {
      // Fallback
      videoSessionHash = '0x' + Date.now().toString(16).padStart(64, '0');
    }

    request.videoRoomId = roomId;
    request.videoSessionHash = videoSessionHash;
    request.state = WorkflowState.VIDEO_VERIFIED;
    const saved = await this.requestRepo.save(request);

    if (this.blockchainService.isConnected && request.onChainId) {
      try {
        await this.blockchainService.recordVideoSession(
          request.onChainId,
          videoSessionHash,
          Date.now() - 300000,
          Date.now()
        );
      } catch (err: any) {
        this.logger.error(`Blockchain record video error: ${err.message}`);
      }
    }

    return saved;
  }

  async submitSignature(id: string, data: { signature: string; notaryDid: string; notaryAddress: string; caProvider: string; notaryId: string }) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');
    
    if (request.state !== WorkflowState.VIDEO_VERIFIED) {
        throw new BadRequestException('Invalid state transition to SIGNED_CA');
    }

    const valResult = await this.pkiService.validateCASignature(data.signature, request.docHash, {
      caProvider: data.caProvider,
      notaryId: data.notaryId,
    });

    if (!valResult.valid) {
      throw new BadRequestException('Invalid CA Signature');
    }

    request.caSignature = data.signature;
    request.notaryDid = data.notaryDid;
    request.notaryAddress = data.notaryAddress;
    request.state = WorkflowState.SIGNED_CA;
    const saved = await this.requestRepo.save(request);

    if (this.blockchainService.isConnected && request.onChainId) {
        try {
            await this.blockchainService.submitCASignature(request.onChainId, data.signature, data.notaryDid);
        } catch (err: any) {
            this.logger.error(`Blockchain submit signature error: ${err.message}`);
        }
    }

    return saved;
  }

  async mintNotarization(id: string, ipfsCid?: string) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');
    
    if (request.state !== WorkflowState.SIGNED_CA) {
        throw new BadRequestException('Invalid state transition to MINTED');
    }

    request.ipfsCid = ipfsCid || request.ipfsCid || `Qm${id.replace(/-/g, '').slice(0, 44)}`;
    request.state = WorkflowState.NOTARIZED_MINTED;

    if (this.blockchainService.isConnected && request.onChainId) {
        try {
            const { tokenId } = await this.blockchainService.mintNotarization(request.onChainId, request.ipfsCid, request.citizenDid);
            request.sbtTokenId = tokenId;
        } catch (err: any) {
            this.logger.error(`Blockchain mint error: ${err.message}`);
            request.sbtTokenId = Math.floor(Math.random() * 10000).toString();
        }
    } else {
        // Mock token ID for DB-only mode
        request.sbtTokenId = Math.floor(Math.random() * 10000).toString();
    }

    return this.requestRepo.save(request);
  }

  async getRequest(id: string) {
    const req = await this.requestRepo.findOne({ where: { id } });
    if (!req) throw new NotFoundException('Request not found');
    return req;
  }

  async listRequests() {
    return this.requestRepo.find({ order: { createdAt: 'DESC' } });
  }

  async verifyByTokenId(tokenId: string) {
    // Try on-chain first
    if (this.blockchainService.isConnected) {
      try {
        const record = await this.blockchainService.getSBTRecord(tokenId);
        if (record) {
          return { source: 'blockchain', tokenId, record, valid: true };
        }
      } catch (err: any) {
        this.logger.warn(`On-chain lookup failed: ${err.message}`);
      }
    }
    // Fallback to DB
    const req = await this.requestRepo.findOne({ where: { sbtTokenId: tokenId } });
    if (!req) throw new NotFoundException(`No notarization found for token ID ${tokenId}`);
    return {
      source: 'database',
      tokenId,
      valid: req.state === WorkflowState.NOTARIZED_MINTED,
      record: {
        docHash: req.docHash,
        videoSessionHash: req.videoSessionHash,
        ipfsCid: req.ipfsCid,
        notaryDid: req.notaryDid,
        citizenDid: req.citizenDid,
        documentType: req.documentType,
        digitalTimestamp: req.updatedAt,
        status: req.state,
        legalReference: 'Luật Công chứng 2024',
      },
    };
  }

  async verifyByDocHash(docHash: string) {
    const req = await this.requestRepo.findOne({ where: { docHash } });
    if (!req) throw new NotFoundException(`No notarization found for document hash ${docHash}`);
    return {
      source: 'database',
      tokenId: req.sbtTokenId,
      valid: req.state === WorkflowState.NOTARIZED_MINTED,
      record: {
        docHash: req.docHash,
        videoSessionHash: req.videoSessionHash,
        ipfsCid: req.ipfsCid,
        notaryDid: req.notaryDid,
        citizenDid: req.citizenDid,
        documentType: req.documentType,
        digitalTimestamp: req.updatedAt,
        status: req.state,
        legalReference: 'Luật Công chứng 2024',
      },
    };
  }
}
