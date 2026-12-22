import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomBytes } from 'crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Like, Repository } from 'typeorm';
import { NotarizationRequestEntity, WorkflowState } from '../../entities/notarization-request.entity';
import { BlockchainService, chainErrorMessage } from '../blockchain/blockchain.service';
import { SessionService } from '../session/session.service';
import { PKIService, CaEnvelope, SignedPayload } from '../pki/pki.service';
import { IdentityService } from '../identity/identity.service';
import { ZkpService } from '../identity/zkp.service';
import { AuthService, CitizenClaims } from '../auth/auth.service';
import { CitizenAuthService } from '../auth/citizen-auth.service';
import { InitiateRequestDto } from './dto/initiate-request.dto';
import { StorageService } from '../storage/storage.service';
import { diffRequest, findOrphans, Issue, Orphan } from './reconcile';
import { createHash } from 'crypto';

/** Who is asking. A citizen may only touch their own request; a notary may see all. */
export type Actor = { notary?: { id: string }; citizen?: CitizenClaims };

/** Fields kept out of every API response: the proof bytes and raw public signals are of no use to a client. */
const HIDDEN_FIELDS = ['zkpProofJson', 'publicSignals'] as const;
const view = (r: NotarizationRequestEntity) => {
  const { zkpProofJson, publicSignals, ...rest } = r as any;
  return rest as Omit<NotarizationRequestEntity, (typeof HIDDEN_FIELDS)[number]>;
};

/** Public certificate number: CC-<year>-<6-digit sequence>, e.g. CC-2026-000001 */
export const CERTIFICATE_NUMBER_RE = /^CC-\d{4}-\d{6}$/i;

/**
 * Document types refused by the online channel. A will is made by the testator in person in front of the notary
 * (Luật Công chứng 2024); a marriage certificate is issued by the civil registry, not notarized. Keep in step with
 * the frontend type list.
 */
export const ONLINE_BLOCKED_TYPES: ReadonlySet<string> = new Set(['WILL', 'DI_CHUC', 'MARRIAGE_CERTIFICATE', 'GIAY_CHUNG_NHAN_KET_HON']);

@Injectable()
export class NotarizationService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotarizationService.name);

  constructor(
    @InjectRepository(NotarizationRequestEntity)
    private requestRepo: Repository<NotarizationRequestEntity>,
    private blockchainService: BlockchainService,
    private sessionService: SessionService,
    private pkiService: PKIService,
    private identityService: IdentityService,
    private zkpService: ZkpService,
    private config: ConfigService,
    private citizenAuth: CitizenAuthService,
    private auth: AuthService,
    private storage: StorageService,
  ) {}

  private sweepTimer?: NodeJS.Timeout;

  /** Minutes an opened room may stay without both parties joining before the request is cancelled (0 = never). */
  private get roomExpiryMinutes(): number {
    const v = Number(this.config.get('ROOM_EXPIRY_MINUTES') ?? process.env.ROOM_EXPIRY_MINUTES ?? 15);
    return Number.isFinite(v) && v >= 0 ? v : 15;
  }

  onModuleInit() {
    if (this.roomExpiryMinutes <= 0) return;
    this.sweepTimer = setInterval(() => this.expireAbandonedRequests().catch((e) => this.logger.error(`Expiry sweep failed: ${e.message}`)), 60_000);
    this.sweepTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.sweepTimer) clearInterval(this.sweepTimer);
  }

  // ---- administrator: single-party requests ----------------------------------------------------

  async hasRequest(id: string): Promise<boolean> {
    return !!(await this.requestRepo.findOne({ where: { id }, select: ['id'] }));
  }

  /** Rows for the administrator, in the same shape as the multi-party cases, with whether the chain agrees on a revocation. */
  async adminList() {
    const all = await this.requestRepo.find({ order: { createdAt: 'DESC' } });
    return Promise.all(
      all.map(async (r) => {
        const revoked = r.state === WorkflowState.REVOKED;
        let chainRevoked: boolean | null = null;
        if (revoked && r.onChainId && this.blockchainService.isConnected) {
          try { chainRevoked = await this.blockchainService.isRevoked(r.onChainId); } catch { chainRevoked = null; }
        }
        return {
          id: r.id,
          kind: 'request' as const,
          certificateNumber: r.certificateNumber ?? null,
          profileId: r.documentType || 'Application',
          state: r.state,
          onChainId: r.onChainId ?? null,
          createdAt: r.createdAt,
          expiresAt: null,
          rejected: false,
          cancelledAt: revoked ? r.updatedAt : null,
          courtRef: null,
          chainOutOfStep: revoked && chainRevoked === false,
        };
      }),
    );
  }

  /** End a request or certificate: revoked here, and on the chain when the service key may (that frees the document lock). */
  async adminRevoke(id: string, reason: string, courtRef: string | null, admin: { id: string }) {
    const r = await this.requestRepo.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Request not found');
    if (r.state === WorkflowState.REVOKED) throw new ConflictException('This request is already revoked');
    const text = (courtRef ? `Court decision ${courtRef}: ` : 'Administrative revocation: ') + reason.trim();
    let revokedOnChain = false;
    let onChainError: string | undefined;
    if (!r.onChainId) onChainError = 'The request has no record on the chain';
    else if (!this.blockchainService.isConnected) onChainError = 'The blockchain is not available';
    else {
      try {
        if (!(await this.blockchainService.relayerIsAdmin())) onChainError = 'The service key does not hold the administrator role on the contract';
        else { await this.blockchainService.revokeRequest(r.onChainId, text.slice(0, 200)); revokedOnChain = true; }
      } catch (err: any) {
        onChainError = chainErrorMessage(err);
      }
    }
    r.state = WorkflowState.REVOKED;
    await this.requestRepo.save(r);
    this.logger.log(`admin ${admin.id} revoked request ${r.id}: ${text.slice(0, 200)} (on chain: ${revokedOnChain})`);
    return { certificateNumber: r.certificateNumber ?? null, revokedOnChain, ...(onChainError ? { onChainError } : {}) };
  }

  async adminRetryChain(id: string, admin: { id: string }) {
    const r = await this.requestRepo.findOne({ where: { id } });
    if (!r) throw new NotFoundException('Request not found');
    if (r.state !== WorkflowState.REVOKED) throw new ConflictException('This request has not been revoked, so there is nothing to send to the chain');
    if (!r.onChainId) throw new ConflictException('The request has no record on the chain');
    if (!this.blockchainService.isConnected) throw new ServiceUnavailableException('The blockchain is not available');
    if (await this.blockchainService.isRevoked(r.onChainId)) throw new ConflictException('The chain already holds this request as revoked');
    if (!(await this.blockchainService.relayerIsAdmin())) throw new ServiceUnavailableException('The service key does not hold the administrator role on the contract');
    try {
      await this.blockchainService.revokeRequest(r.onChainId, `Administrative retry for ${r.certificateNumber ?? r.id}`);
    } catch (err: any) {
      throw new ServiceUnavailableException(`The chain refused the revocation: ${chainErrorMessage(err)}`);
    }
    this.logger.log(`admin ${admin.id} re-sent revocation of request ${r.id}`);
    return { certificateNumber: r.certificateNumber ?? null, revokedOnChain: true };
  }

  /**
   * Cancel requests still at the first step whose room was opened more than ROOM_EXPIRY_MINUTES ago and where the
   * citizen and the notary never both joined. The on-chain request is cancelled first (it frees the document lock);
   * when the chain cannot do that right now the request stays as it is and is tried again on the next sweep.
   */
  async expireAbandonedRequests(now = Date.now()): Promise<number> {
    const minutes = this.roomExpiryMinutes;
    if (minutes <= 0) return 0;
    const cutoff = new Date(now - minutes * 60_000);
    const stale = await this.requestRepo.find({ where: { state: WorkflowState.INITIATED, createdAt: LessThan(cutoff) } });
    let cancelled = 0;
    for (const r of stale) {
      try {
        if (r.videoRoomId && (await this.sessionService.bothHaveJoined(r.videoRoomId))) continue;
        if (r.onChainId && this.blockchainService.isConnected) {
          if (!(await this.blockchainService.relayerIsAdmin())) {
            this.logger.warn(`Request ${r.id} timed out but the service key cannot cancel it on-chain (not an administrator)`);
            continue;
          }
          await this.blockchainService.revokeRequest(r.onChainId, `Room expired: both parties did not join within ${minutes} minutes`);
        }
        r.state = WorkflowState.REVOKED;
        await this.requestRepo.save(r);
        cancelled++;
        this.logger.log(`Request ${r.id} cancelled: both parties did not join within ${minutes} minutes`);
      } catch (err: any) {
        this.logger.warn(`Could not cancel timed-out request ${r.id}: ${err.shortMessage || err.message}`);
      }
    }
    return cancelled;
  }

  /** Offline mode (no chain) exists only as an explicit opt-in for development; by default every step needs the chain. */
  private get allowOffline(): boolean {
    return this.config.get('allowOffline') === true;
  }

  private assertOnChain(request: NotarizationRequestEntity) {
    if (this.allowOffline) return;
    if (!this.blockchainService.isConnected || !request.onChainId) {
      throw new ServiceUnavailableException('The blockchain is not available, so this step cannot be completed safely');
    }
  }

  async initiateRequest(data: InitiateRequestDto) {
    // 0. Types that may not be notarized over the online channel (checked first so a refusal burns no nonce)
    if (ONLINE_BLOCKED_TYPES.has(data.documentType)) {
      throw new BadRequestException(
        'This type of document cannot be notarized online. A will must be made in person at a notary office.',
      );
    }
    // 1. Wallet control: the citizen signed (address, DID, document, single-use nonce). Cheapest check first.
    this.citizenAuth.verifyAndConsume(data.nonce, data.walletSignature, {
      citizenAddress: data.citizenAddress,
      citizenDid: data.citizenDid,
      docHash: data.docHash,
      documentType: data.documentType,
    });

    // 2. The BNeID Verifiable Credential (signature, issuer, expiry), bound to the DID the citizen claims
    const vcResult = await this.identityService.verifyVC(data.vc);
    if (!vcResult.valid) {
      throw new BadRequestException(`Invalid Verifiable Credential: ${vcResult.errors.join(', ')}`);
    }
    if (data.vc.credentialSubject?.id !== data.citizenDid) {
      throw new BadRequestException('Credential subject does not match citizenDid');
    }

    // 3. The zero-knowledge age proof: real Groth16 check + issuer key, year, min age, wallet and DID binding
    const zk = await this.zkpService.verifyAgeProof(data.zkpProof, data.citizenAddress, data.citizenDid);
    if (!zk.valid) {
      throw new BadRequestException(`Invalid age proof: ${zk.error}`);
    }
    const signals = data.zkpProof.publicSignals.map(String);

    if (!this.blockchainService.isConnected && !this.allowOffline) {
      throw new ServiceUnavailableException('The blockchain is not available, so a request cannot be accepted right now');
    }

    // 3b. One document, one active notarization (the contract enforces the same rule; this gives a clear answer first)
    const dup = await this.requestRepo.findOne({ where: { docHash: data.docHash } });
    if (dup && dup.state !== WorkflowState.REVOKED) {
      throw new ConflictException('This document already has an active notarization request');
    }

    // 4. The server picks the room code (a client-chosen one could collide with, or hijack, someone else's room)
    const roomId = randomBytes(8).toString('hex');

    // 5. On-chain first: a request that never reached the chain must not exist in the database
    let onChainId: string | undefined;
    if (this.blockchainService.isConnected) {
      try {
        const { requestId } = await this.blockchainService.initiateRequest(
          data.citizenAddress,
          data.citizenDid,
          data.docHash,
          data.documentType,
          await this.zkpService.toSolidity(data.zkpProof),
        );
        onChainId = requestId;
      } catch (err: any) {
        this.logger.error(`Blockchain initiate error: ${err.message}`);
        if (/already has an active notarization/.test(err.message || '')) {
          throw new ConflictException('This document already has an active notarization request');
        }
        throw new ServiceUnavailableException(`On-chain request failed: ${err.shortMessage || 'please try again'}`);
      }
    }

    const saved = await this.requestRepo.save(
      this.requestRepo.create({
        onChainId,
        citizenDid: data.citizenDid,
        citizenAddress: data.citizenAddress,
        docHash: data.docHash,
        docName: data.docName,
        documentType: data.documentType,
        videoRoomId: roomId,
        zkpProofJson: JSON.stringify(data.zkpProof.proof),
        publicSignals: signals.join(','),
        citizenIdCommitmentHash: signals[4],
        state: WorkflowState.INITIATED,
      }),
    );

    // The citizen's access to this one request and its video room
    const citizenToken = this.auth.issueCitizenToken({ requestId: saved.id, address: data.citizenAddress, roomId });
    return { ...view(saved), citizenToken };
  }

  /**
   * Seal the video session for this request. The evidence comes from the server's own session ledger
   * (authenticated presence + received recordings); nothing the client sends is used as evidence.
   */
  async recordVideoSession(id: string, notary: { id: string }) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');
    if (request.state !== WorkflowState.INITIATED) {
      throw new BadRequestException('Invalid state transition to VIDEO_VERIFIED');
    }
    if (!request.videoRoomId) throw new BadRequestException('This request has no video room');
    this.assertOnChain(request);

    const seal = await this.sessionService.seal(request.videoRoomId, {
      requestId: request.id,
      docHash: request.docHash,
      citizenDid: request.citizenDid,
      notaryId: notary.id,
    });

    // Chain first: if the on-chain record fails the request must not move forward
    if (this.blockchainService.isConnected && request.onChainId) {
      try {
        await this.blockchainService.recordVideoSession(request.onChainId, seal.videoSessionHash, seal.startedAtUnix, seal.endedAtUnix);
      } catch (err: any) {
        this.logger.error(`Blockchain record video error: ${err.message}`);
        throw new BadRequestException(`On-chain record failed: ${err.shortMessage || err.message}`);
      }
    }

    request.videoSessionHash = seal.videoSessionHash;
    request.state = WorkflowState.VIDEO_VERIFIED;
    return view(await this.requestRepo.save(request));
  }

  /**
   * The notary signs with the certificate their CA issued to them. The signed payload is built here from the
   * stored request (document hash, video session hash, parties), so a signature is only ever about this request.
   */
  async submitSignature(id: string, notary: { id: string; did: string; address: string }) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');
    if (request.state !== WorkflowState.VIDEO_VERIFIED) {
      throw new BadRequestException('Invalid state transition to SIGNED_CA');
    }

    this.assertOnChain(request);

    const caProvider = await this.pkiService.caOfNotary(notary.id);
    if (!caProvider) throw new BadRequestException('No certificate for this notary');

    const payload: SignedPayload = {
      v: 1,
      requestId: request.id,
      docHash: request.docHash,
      videoSessionHash: request.videoSessionHash,
      citizenDid: request.citizenDid,
      notaryDid: notary.did,
      caProvider,
      signedAt: new Date().toISOString(),
    };
    const envelope = await this.pkiService.signAsNotary(notary.id, payload);

    // Never store a signature that does not validate
    const check = await this.pkiService.validateEnvelope(envelope, {
      requestId: request.id,
      docHash: request.docHash,
      videoSessionHash: request.videoSessionHash,
      citizenDid: request.citizenDid,
    });
    if (!check.valid) {
      this.logger.error(`Signature self-check failed: ${check.errors.join('; ')}`);
      throw new BadRequestException('Invalid CA Signature');
    }

    if (this.blockchainService.isConnected && request.onChainId) {
      try {
        await this.blockchainService.submitCASignature(request.onChainId, envelope.signature, notary.did);
      } catch (err: any) {
        this.logger.error(`Blockchain submit signature error: ${err.message}`);
        throw new BadRequestException(`On-chain signature failed: ${err.shortMessage || err.message}`);
      }
    }

    request.caSignature = envelope.signature;
    request.caEnvelope = JSON.stringify(envelope);
    request.notaryDid = notary.did;
    request.notaryAddress = notary.address;
    request.state = WorkflowState.SIGNED_CA;
    return view(await this.requestRepo.save(request));
  }

  /** The document is encrypted and stored once, only if it is exactly the file the citizen committed to (docHash). */
  async storeDocument(id: string, file: { buffer: Buffer; originalname?: string }, actor: Actor) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');
    this.assertCanRead(request, actor);
    if (request.state === WorkflowState.NOTARIZED_MINTED || request.state === WorkflowState.REVOKED) {
      throw new BadRequestException('This request is closed');
    }
    if (request.ipfsCid) throw new ConflictException('The document for this request was already uploaded');
    if (!file?.buffer?.length) throw new BadRequestException('No file provided');

    const hash = '0x' + createHash('sha256').update(file.buffer).digest('hex');
    if (hash !== request.docHash) {
      throw new BadRequestException('This file is not the document the request was created for (hash mismatch)');
    }
    const stored = await this.storage.put(file.buffer, `doc:${request.id}`);
    request.ipfsCid = stored.cid;
    request.docSize = file.buffer.length;
    request.docBackend = stored.backend;
    return view(await this.requestRepo.save(request));
  }

  async readDocument(id: string, actor: Actor): Promise<Buffer> {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');
    this.assertCanRead(request, actor);
    if (!request.ipfsCid) throw new NotFoundException('No document has been uploaded for this request');
    try {
      return await this.storage.get(request.ipfsCid, `doc:${request.id}`);
    } catch (err: any) {
      this.logger.error(`Document read failed for ${id}: ${err.message}`);
      throw new ServiceUnavailableException('The stored document could not be read or failed its integrity check');
    }
  }

  async mintNotarization(id: string) {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Request not found');

    if (request.state !== WorkflowState.SIGNED_CA) {
      throw new BadRequestException('Invalid state transition to MINTED');
    }
    this.assertOnChain(request);

    // The CID on-chain is the one of the document the citizen uploaded; the caller cannot choose another
    if (!request.ipfsCid) throw new BadRequestException('The document has not been uploaded yet');

    if (this.blockchainService.isConnected && request.onChainId) {
      try {
        const { tokenId } = await this.blockchainService.mintNotarization(request.onChainId, request.ipfsCid);
        request.sbtTokenId = tokenId;
      } catch (err: any) {
        // Never fabricate a token ID: the request stays SIGNED_CA so the mint can be retried.
        this.logger.error(`Blockchain mint error: ${err.message}`);
        throw new BadRequestException(`On-chain mint failed: ${err.shortMessage || err.message}`);
      }
    } else {
      // Only reachable with OFFLINE_MODE=true (development): there is no real token, so say so
      request.sbtTokenId = `offline-${randomBytes(4).toString('hex')}`;
    }
    request.state = WorkflowState.NOTARIZED_MINTED;

    return view(await this.saveWithCertificateNumber(request));
  }

  /** The next free number of the year. The unique index is the real guard; this only picks a candidate. */
  private async nextCertificateNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `CC-${year}-`;
    const last = await this.requestRepo.findOne({
      where: { certificateNumber: Like(`${prefix}%`) },
      order: { certificateNumber: 'DESC' },
    });
    let top = last?.certificateNumber ?? null;
    // Multi-party cases draw from the same number space: never hand out a number a case already holds
    try {
      const rows: { n: string | null }[] | undefined = await (this.requestRepo as any).manager?.query(
        `SELECT MAX("certificateNumber") AS n FROM "cases" WHERE "certificateNumber" LIKE ?`,
        [`${prefix}%`],
      );
      const other = rows?.[0]?.n;
      if (other && (!top || other > top)) top = other;
    } catch {
      /* no cases table (very old database): nothing to take into account */
    }
    const seq = top ? parseInt(top.slice(prefix.length), 10) + 1 : 1;
    return `${prefix}${String(seq).padStart(6, '0')}`;
  }

  /** Save a freshly minted request together with its certificate number; on a number collision, take the next one. */
  private async saveWithCertificateNumber(request: NotarizationRequestEntity) {
    if (request.certificateNumber) return this.requestRepo.save(request);
    for (let attempt = 0; ; attempt++) {
      request.certificateNumber = await this.nextCertificateNumber();
      try {
        return await this.requestRepo.save(request);
      } catch (err: any) {
        const collision = /UNIQUE|unique|duplicate/i.test(err?.message || '');
        if (!collision || attempt >= 5) {
          request.certificateNumber = null;
          throw err;
        }
      }
    }
  }

  /**
   * Compare every database row that has an on-chain id with the chain (the source of truth) and list chain requests
   * that have no row. With `repair`, rows that are merely behind the chain (a transaction succeeded but the database
   * write after it failed) are brought up to date; anything else is only reported.
   */
  async reconcile(repair = false): Promise<{ checked: number; issues: (Issue & { repaired: boolean })[]; orphans: Orphan[] }> {
    try {
      await this.blockchainService.assertReachable();
    } catch {
      throw new ServiceUnavailableException('The blockchain is not reachable, so nothing can be compared');
    }
    const rows = await this.requestRepo.find();
    const onChain = rows.filter((r) => r.onChainId);
    const issues: (Issue & { repaired: boolean })[] = [];
    for (const row of onChain) {
      const chain = await this.blockchainService.getRequest(row.onChainId);
      const issue = diffRequest(row, chain && { docHash: chain.docHash, state: chain.state, sbtTokenId: chain.sbtTokenId, ipfsCid: chain.ipfsCid });
      if (!issue) continue;
      let repaired = false;
      if (repair && issue.kind === 'DB_BEHIND' && issue.patch) {
        await this.requestRepo.save(Object.assign(row, issue.patch));
        repaired = true;
        this.logger.warn(`Reconciled ${row.id}: ${issue.detail}`);
      }
      issues.push({ ...issue, repaired });
    }
    const fromBlock = Number(this.config.get('workflowDeployBlock') ?? 0);
    // Requests of multi-party cases live in their own table: they are known, not orphans
    let caseRows: { onChainId: string }[] = [];
    try {
      caseRows = (await (this.requestRepo as any).manager?.query(`SELECT "onChainId" FROM "cases" WHERE "onChainId" IS NOT NULL`)) ?? [];
    } catch {
      /* no cases table */
    }
    const orphans = findOrphans(await this.blockchainService.listRequestEvents(fromBlock), [...rows, ...(caseRows as any[])]);
    return { checked: onChain.length, issues, orphans };
  }

  /** A citizen may read only the request their token was issued for; a notary may read any. */
  private assertCanRead(req: NotarizationRequestEntity, actor?: Actor) {
    if (actor?.notary) return;
    if (actor?.citizen && actor.citizen.requestId === req.id) return;
    throw new ForbiddenException('You do not have access to this request');
  }

  async getRequest(id: string, actor?: Actor) {
    const req = await this.requestRepo.findOne({ where: { id } });
    if (!req) throw new NotFoundException('Request not found');
    this.assertCanRead(req, actor);
    return view(req);
  }

  async getRequestByRoom(roomId: string, actor?: Actor) {
    const req = await this.requestRepo.findOne({ where: { videoRoomId: roomId }, order: { createdAt: 'DESC' } });
    if (!req) throw new NotFoundException('No request for this room');
    this.assertCanRead(req, actor);
    return view(req);
  }

  async listRequests() {
    return (await this.requestRepo.find({ order: { createdAt: 'DESC' } })).map(view);
  }

  /** Accepts a certificate number (CC-2026-000001) or, for older links, a bare on-chain token ID. */
  async verifyByTokenId(input: string) {
    const isCertificateNumber = CERTIFICATE_NUMBER_RE.test(input);
    let byNumber: NotarizationRequestEntity | null = null;
    let tokenId = input;
    if (isCertificateNumber) {
      byNumber = await this.requestRepo.findOne({ where: { certificateNumber: input.toUpperCase() } });
      if (!byNumber || !byNumber.sbtTokenId) throw new NotFoundException(`No notarization found for certificate ${input}`);
      tokenId = byNumber.sbtTokenId;
    }

    // Token IDs restart at 1 on a new chain, so several rows can carry the same one: newest first, and the row
    // that really owns the on-chain record is the one whose document hash matches it.
    const candidates = byNumber
      ? [byNumber]
      : await this.requestRepo.find({ where: { sbtTokenId: tokenId }, order: { createdAt: 'DESC' } });

    if (this.blockchainService.isConnected) {
      try {
        const record = await this.blockchainService.getSBTRecord(tokenId);
        if (record) {
          const req = candidates.find((r) => r.docHash.toLowerCase() === String(record.docHash).toLowerCase());
          if (isCertificateNumber && !req) {
            throw new NotFoundException(`Certificate ${input} is not recorded on the current blockchain`);
          }
          const evidence = req ? await this.evidenceOf(req, record.notarySignature) : {};
          return { source: 'blockchain', tokenId, certificateNumber: req?.certificateNumber ?? null, record, valid: true, ...evidence };
        }
      } catch (err: any) {
        if (err instanceof NotFoundException) throw err;
        this.logger.warn(`On-chain lookup failed: ${err.message}`);
      }
    }
    // Fallback to DB
    const req = candidates[0];
    if (!req) throw new NotFoundException(`No notarization found for ${isCertificateNumber ? 'certificate' : 'token ID'} ${input}`);
    return {
      ...(await this.evidenceOf(req)),
      source: 'database',
      tokenId,
      certificateNumber: req.certificateNumber ?? null,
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

  async verifyByDocHash(rawDocHash: string) {
    const docHash = rawDocHash.toLowerCase();
    // A document can be notarized again after a revocation: report the live notarization if there is one
    const req = await this.requestRepo.findOne({ where: { docHash }, order: { createdAt: 'DESC' } });
    if (!req) throw new NotFoundException(`No notarization found for document hash ${docHash}`);
    return {
      ...(await this.evidenceOf(req)),
      source: 'database',
      tokenId: req.sbtTokenId,
      certificateNumber: req.certificateNumber ?? null,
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

  /**
   * Independent re-check of the stored evidence: the CA signature (certificate chain, revocation, content),
   * that it equals the signature recorded on-chain, and a summary of the sealed video session.
   */
  private async evidenceOf(req: NotarizationRequestEntity, onChainSignature?: string) {
    let caValidation: any = null;
    if (req.caEnvelope) {
      try {
        const envelope: CaEnvelope = JSON.parse(req.caEnvelope);
        caValidation = await this.pkiService.validateEnvelope(envelope, {
          requestId: req.id,
          docHash: req.docHash,
          videoSessionHash: req.videoSessionHash,
          citizenDid: req.citizenDid,
        });
        if (onChainSignature !== undefined) {
          const onChainHex = String(onChainSignature).replace(/^0x/, '').toLowerCase();
          caValidation.matchesOnChain = onChainHex === envelope.signature.toLowerCase();
          if (!caValidation.matchesOnChain) {
            caValidation.valid = false;
            caValidation.errors = [...caValidation.errors, 'Signature differs from the one recorded on-chain'];
          }
        }
      } catch {
        caValidation = { valid: false, errors: ['Stored signature could not be read'] };
      }
    }
    const videoSession = req.videoRoomId ? await this.sessionService.getEvidence(req.videoRoomId) : null;
    return { caValidation, videoSession };
  }
}
