import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { id as keccakId, verifyTypedData } from 'ethers';
import { Repository } from 'typeorm';
import { WorkflowState } from '../../entities/notarization-request.entity';
import { CaseCheckEntity, CaseComplaintEntity, CaseNoteEntity, CaseEntity, CaseEventEntity, CaseEvidenceEntity, CasePartyEntity, CaseSignatureEntity, PartyStatus } from '../../entities/case.entity';
import { BlockchainService, chainErrorMessage } from '../blockchain/blockchain.service';
import { SessionService } from '../session/session.service';
import { CaEnvelope, OrgSealEnvelope, OrgSealPayload, PKIService, SignedPayload, TimestampToken, sha256Hex } from '../pki/pki.service';
import { IdentityService } from '../identity/identity.service';
import { ZkpService } from '../identity/zkp.service';
import { AuthService, CitizenClaims } from '../auth/auth.service';
import { CitizenAuthService } from '../auth/citizen-auth.service';
import { StorageService } from '../storage/storage.service';
import { CERTIFICATE_NUMBER_RE } from '../notarization/notarization.service';
import { CreateCaseDto, JoinCaseDto, PartyEvidenceDto } from './dto/case.dto';
import { CHANNEL_INDEX, CaseProfile, checkParties, findProfile, partiesRoot, profileHash, profileKey, roleKey } from './case-profile';
import { CaseProfilesService } from './case-profiles.service';
import { AssetRegistryService } from './asset-registry.service';
import { pageHashesOf } from './case-pages';

/** Who is asking. A citizen holds a token for ONE case (as one party); a notary may see all. */
export type Actor = { notary?: { id: string }; citizen?: CitizenClaims };

/** What a party signs: the document hash, under the rules and the position of that party in this case. */
const PARTY_SIGN_TYPES = {
  PartySign: [
    { name: 'requestId', type: 'uint256' },
    { name: 'partyIndex', type: 'uint256' },
    { name: 'docHash', type: 'bytes32' },
    { name: 'profileHash', type: 'bytes32' },
  ],
};

/** What a party signs to acknowledge every page: the list of page hashes (profiles that sign page by page) */
const PAGES_TYPES = {
  PagesAck: [
    { name: 'requestId', type: 'uint256' },
    { name: 'partyIndex', type: 'uint256' },
    { name: 'docHash', type: 'bytes32' },
    { name: 'pageHashes', type: 'bytes32[]' },
  ],
};
const ASSET_REF_RE = /^[A-Z0-9][A-Z0-9\-\/.]{3,39}$/;

type CheckRow = { kind: string; result: string; detail: Record<string, unknown> };
const PHOTO = 'SIGNING_PHOTO';
const MAX_PHOTO = 3 * 1024 * 1024;
const OPEN_FOR_DOCUMENT = [WorkflowState.INITIATED, WorkflowState.VIDEO_VERIFIED];

@Injectable()
export class CaseService {
  private readonly logger = new Logger(CaseService.name);

  constructor(
    @InjectRepository(CaseEntity) private cases: Repository<CaseEntity>,
    @InjectRepository(CasePartyEntity) private parties: Repository<CasePartyEntity>,
    @InjectRepository(CaseSignatureEntity) private signatures: Repository<CaseSignatureEntity>,
    @InjectRepository(CaseEventEntity) private events: Repository<CaseEventEntity>,
    private chain: BlockchainService,
    private sessions: SessionService,
    private pki: PKIService,
    private identity: IdentityService,
    private zkp: ZkpService,
    private citizenAuth: CitizenAuthService,
    private auth: AuthService,
    private storage: StorageService,
    private profiles: CaseProfilesService,
    @InjectRepository(CaseEvidenceEntity) private evidence: Repository<CaseEvidenceEntity>,
    private registry: AssetRegistryService,
    @InjectRepository(CaseCheckEntity) private checks: Repository<CaseCheckEntity>,
    @InjectRepository(CaseComplaintEntity) private complaints: Repository<CaseComplaintEntity>,
    @InjectRepository(CaseNoteEntity) private notes: Repository<CaseNoteEntity>,
  ) {}

  // ---- helpers --------------------------------------------------------------------------------

  /** Cases always need the chain: the contract is what enforces who may join, sign and seal. */
  private assertChain() {
    if (!this.chain.isConnected) throw new ServiceUnavailableException('The blockchain is not available, so a case cannot be handled right now');
  }

  private async log(caseId: string, actor: string, type: string, payload?: unknown) {
    await this.events.save(this.events.create({ caseId, actor, type, payload: payload === undefined ? null : JSON.stringify(payload) }));
  }

  private profileOf(c: CaseEntity): CaseProfile {
    const p = findProfile(c.profileId);
    if (!p || p.version !== c.profileVersion || profileHash(p) !== c.profileHash) {
      // The case was opened under rules this build no longer carries. Refuse rather than guess.
      throw new ServiceUnavailableException(`The rules this case was opened under (${c.profileId} v${c.profileVersion}) are not available`);
    }
    return p;
  }

  private async load(id: string): Promise<CaseEntity> {
    const c = await this.cases.findOne({ where: { id } });
    if (!c) throw new NotFoundException('Case not found');
    return c;
  }

  /** Like load, but a case the notary refused takes no more steps. */
  private async loadOpen(id: string): Promise<CaseEntity> {
    const c = await this.load(id);
    if (c.rejectedAt) throw new ConflictException(`The notary refused this case: ${c.rejectReason}`);
    return c;
  }

  private async partiesOf(caseId: string): Promise<CasePartyEntity[]> {
    return (await this.parties.find({ where: { caseId } })).sort((a, b) => a.position - b.position);
  }

  /** Run a contract call; its refusal reason becomes the answer. */
  private async onChain<T>(what: string, fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err: any) {
      this.logger.error(`On-chain ${what} failed: ${err.message}`);
      const reason = chainErrorMessage(err);
      if (/asset already in use/.test(reason)) throw new ConflictException('This asset already has an active notarization');
      if (/already has an active notarization/.test(reason)) throw new ConflictException('This document already has an active notarization request');
      throw new BadRequestException(`On-chain ${what} failed: ${reason}`);
    }
  }

  private assertCanRead(c: CaseEntity, actor?: Actor) {
    if (actor?.notary) return;
    if (actor?.citizen && actor.citizen.requestId === c.id) return;
    throw new ForbiddenException('You do not have access to this case');
  }

  /** The party a citizen token stands for (the token pins the case, the address and the room). */
  private partyOf(list: CasePartyEntity[], actor?: Actor): CasePartyEntity {
    const claims = actor?.citizen;
    const me = claims && list.find((p) => p.address === claims.address.toLowerCase() && p.videoRoomId === claims.roomId);
    if (!me) throw new ForbiddenException('Only a party of this case can do this');
    return me;
  }

  private tokenFor(c: CaseEntity, p: CasePartyEntity) {
    return this.auth.issueCitizenToken({ requestId: c.id, address: p.address, roomId: p.videoRoomId });
  }

  /** What a client may see of a party. The proof and signals are never returned; the commitment only to a notary. */
  private partyView(p: CasePartyEntity, signedAt: Map<number, Date>, forNotary: boolean, photos: Set<number>) {
    const { zkpProofJson, publicSignals, commitment, ...rest } = p as any;
    return { ...rest, ...(forNotary ? { commitment } : {}), signed: signedAt.has(p.position), signedAt: signedAt.get(p.position) ?? null, hasPhoto: photos.has(p.position) };
  }

  private async view(c: CaseEntity, actor?: Actor) {
    const profile = findProfile(c.profileId);
    const list = await this.partiesOf(c.id);
    const sigs = new Map((await this.signatures.find({ where: { caseId: c.id } })).map((s) => [s.position, s.signedAt]));
    const photos = new Set((await this.evidence.find({ where: { caseId: c.id } })).map((e) => e.position));
    return {
      ...c,
      checks: await this.checks.find({ where: { caseId: c.id } }),
      notice: profile?.noticePeriodDays
        ? {
            endsAt: c.noticeEndsAt,
            confirmedAt: c.noticeConfirmedAt,
            location: c.noticeLocation ?? null,
            blocked: await this.noticeBlock(c, profile),
            // The text of a complaint and who filed it are for the notary
            complaints: (await this.complaintsOf(c.id)).map((x) => (actor?.notary ? x : { id: x.id, createdAt: x.createdAt, resolvedAt: x.resolvedAt, outcome: x.outcome })),
          }
        : null,
      pageCount: c.pageHashes ? (JSON.parse(c.pageHashes) as string[]).length : 0,
      rejected: !!c.rejectedAt,
      sealed: !!(c.orgSeal && c.timestampToken),
      profile: profile && { id: profile.id, version: profile.version, name: profile.name, signing: profile.signing, partySignatures: profile.partySignatures, roles: profile.roles, requiredAttestations: profile.requiredAttestations ?? [], sealedRecord: !!profile.sealedRecord },
      parties: list.map((p) => this.partyView(p, sigs, !!actor?.notary, photos)),
      signedCount: sigs.size,
    };
  }

  /** Wallet challenge + BNeID credential + zero-knowledge age proof of one person, for a given seat. */
  private async verifyPerson(e: PartyEvidenceDto, address: string, profile: CaseProfile, docHash: string) {
    this.citizenAuth.verifyAndConsume(e.nonce, e.walletSignature, {
      citizenAddress: address,
      citizenDid: e.citizenDid,
      docHash,
      documentType: profile.id,
    });
    const vc = await this.identity.verifyVC(e.vc as any);
    if (!vc.valid) throw new BadRequestException(`Invalid Verifiable Credential: ${vc.errors.join(', ')}`);
    if ((e.vc as any).credentialSubject?.id !== e.citizenDid) throw new BadRequestException('Credential subject does not match citizenDid');
    const zk = await this.zkp.verifyAgeProof(e.zkpProof, address, e.citizenDid);
    if (!zk.valid) throw new BadRequestException(`Invalid age proof: ${zk.error}`);
    return e.zkpProof.publicSignals.map(String);
  }

  // ---- opening and joining --------------------------------------------------------------------

  listProfiles() {
    return this.profiles.list().map((p) => ({ ...p, hash: profileHash(p), key: profileKey(p) }));
  }

  // ---- the asset and the outside checks (simulated registry) ---------------------------------------

  private assetOf(profile: CaseProfile, ref?: string): { text: string; ref: string; key: string } | null {
    if (!profile.assetRef) {
      if (ref) throw new BadRequestException(`${profile.name} is not about a particular asset`);
      return null;
    }
    const normalized = String(ref ?? '').trim().toUpperCase();
    if (!ASSET_REF_RE.test(normalized)) throw new BadRequestException(`Give the asset (${profile.assetRef.label}) in letters, digits, - / . (4 to 40 characters)`);
    const text = `${profile.assetRef.kind}:${normalized}`;
    return { text, ref: normalized, key: keccakId(text) };
  }

  /**
   * Ask the (simulated) registry about the asset and about its owners. `complete`: every party has joined, so
   * every recorded owner must be one of the sellers (a co-owner spouse cannot be left out). Returns the rows to
   * keep and the first thing that blocks the notarization, if any.
   */
  private checkAsset(profile: CaseProfile, assetText: string, parties: { role: string; did: string | null }[], complete: boolean): { rows: CheckRow[]; problem?: string } {
    const look = this.registry.lookup(assetText);
    const rows: CheckRow[] = [];
    if (!look.found || !look.record) {
      rows.push({ kind: 'ASSET_REGISTRY', result: 'NOT_FOUND', detail: { asset: assetText } });
      return { rows, problem: profile.assetRef?.kind === 'ESTATE' ? 'This death certificate is not in the (simulated) civil registry' : 'This asset is not in the land registry' };
    }
    const rec = look.record;
    rows.push({ kind: 'ASSET_REGISTRY', result: rec.status, detail: { asset: assetText, description: rec.description, note: rec.note ?? null } });
    if (rec.status === 'RESTRAINED') return { rows, problem: `This asset is restrained and cannot be notarized${rec.note ? ': ' + rec.note : ''}` };
    if (rec.status === 'MORTGAGED') return { rows, problem: `This asset is mortgaged and cannot be sold without the release of the mortgage${rec.note ? ': ' + rec.note : ''}` };

    const ownerRoles = profile.assetRef?.ownerRoles ?? [];
    const owners = parties.filter((p) => ownerRoles.includes(p.role) && p.did);
    if (rec.ownerDids.length === 0) {
      rows.push({ kind: 'ASSET_OWNER', result: 'OWNER_UNVERIFIED', detail: { reason: 'the simulated registry records no owner for this asset' } });
      return { rows };
    }
    for (const o of owners) {
      if (!rec.ownerDids.includes(o.did!)) {
        rows.push({ kind: 'ASSET_OWNER', result: 'OWNER_MISMATCH', detail: { role: o.role } });
        return { rows, problem: profile.assetRef?.kind === 'ESTATE' ? 'A party is not a recorded heir of this estate' : 'A seller is not a recorded owner of this asset' };
      }
    }
    if (complete) {
      const missing = rec.ownerDids.filter((d) => !owners.some((o) => o.did === d));
      if (missing.length) {
        rows.push({ kind: 'ASSET_OWNER', result: 'OWNER_MISSING', detail: { missing: missing.length } });
        return { rows, problem: profile.assetRef?.kind === 'ESTATE' ? `${missing.length} recorded heir(s) are not among the parties: every heir must take part` : `${missing.length} recorded owner(s) of this asset are not among the sellers: all co-owners must take part` };
      }
    }
    rows.push({ kind: 'ASSET_OWNER', result: 'CLEAR', detail: { owners: owners.length } });
    return { rows };
  }

  private async keepChecks(caseId: string, rows: CheckRow[], by: string) {
    for (const r of rows) {
      await this.checks.save(this.checks.create({ caseId, kind: r.kind, source: 'SIMULATED_REGISTRY', result: r.result, detail: JSON.stringify(r.detail), by }));
    }
  }

  /** The notary asks the registry again (the state of an asset can change while a case is open). */
  async runChecks(id: string, notary: { id: string }) {
    const c = await this.loadOpen(id);
    const profile = this.profileOf(c);
    if (!profile.assetRef || !c.assetRef) throw new BadRequestException('This kind of transaction has no asset to check');
    const list = await this.partiesOf(c.id);
    const out = this.checkAsset(profile, `${profile.assetRef.kind}:${c.assetRef}`, list, list.every((p) => p.status === PartyStatus.JOINED));
    await this.keepChecks(c.id, out.rows, `notary:${notary.id}`);
    await this.log(c.id, `notary:${notary.id}`, 'CHECKS_RUN', { ok: !out.problem, problem: out.problem ?? null });
    return { ok: !out.problem, problem: out.problem ?? null, checks: await this.checks.find({ where: { caseId: c.id } }) };
  }

  /**
   * The notary states, for a profile that asks for it, that the person has capacity and acts freely. A "no" is a
   * refusal of the case (Điều 42(2) Luật CC), with the reason kept; a "yes" is a record that the seal needs.
   */
  async attest(id: string, kind: string, passed: boolean, note: string | undefined, notary: { id: string }) {
    const c = await this.loadOpen(id);
    const profile = this.profileOf(c);
    if (!profile.requiredAttestations?.includes(kind)) throw new BadRequestException(`${profile.name} does not ask for ${kind}`);
    if (c.state !== WorkflowState.INITIATED && c.state !== WorkflowState.VIDEO_VERIFIED) throw new BadRequestException('It is too late to record this: the notary has already sealed the case');
    const text = String(note ?? '').trim();
    if (!passed && text.length < 10) throw new BadRequestException('Give the reason for refusing (at least 10 characters)');
    await this.checks.save(this.checks.create({ caseId: c.id, kind, source: 'NOTARY', result: passed ? 'PASS' : 'FAIL', detail: JSON.stringify({ note: text || null }), by: `notary:${notary.id}` }));
    await this.log(c.id, `notary:${notary.id}`, passed ? 'ATTESTED' : 'ATTESTATION_FAILED', { kind });
    if (!passed) return this.reject(id, `${kind} not satisfied: ${text}`, notary);
    return this.view(c, { notary });
  }

  /** The statements a profile requires that the notary has not recorded as passed */
  private async missingAttestations(c: CaseEntity, profile: CaseProfile): Promise<string[]> {
    const rows = await this.checks.find({ where: { caseId: c.id, source: 'NOTARY', result: 'PASS' } });
    return (profile.requiredAttestations ?? []).filter((k) => !rows.some((r) => r.kind === k));
  }

  // ---- the public notice (inheritance) -------------------------------------------------------------

  private async complaintsOf(caseId: string) {
    return this.complaints.find({ where: { caseId } });
  }

  /** What stops the case from going on because of the notice, or null */
  private async noticeBlock(c: CaseEntity, profile: CaseProfile): Promise<string | null> {
    if (!profile.noticePeriodDays) return null;
    const open = (await this.complaintsOf(c.id)).filter((x) => !x.resolvedAt).length;
    if (open) return `The case is on hold: ${open} complaint(s) against the notice must be decided by the notary first`;
    if (!c.noticeConfirmedAt) return 'The public notice has not been confirmed by the commune yet';
    const now = await this.chain.now();
    if (c.noticeEndsAt && now * 1000 < c.noticeEndsAt.getTime()) return `The notice period runs until ${c.noticeEndsAt.toISOString()}`;
    return null;
  }

  /** Public: what the notice says, with no names */
  async publicNotice(id: string) {
    const c = await this.load(id);
    const profile = this.profileOf(c);
    if (!profile.noticePeriodDays) throw new NotFoundException('This case has no public notice');
    const list = await this.partiesOf(c.id);
    const complaints = await this.complaintsOf(c.id);
    const now = this.chain.isConnected ? await this.chain.now() : Math.floor(Date.now() / 1000);
    return {
      id: c.id,
      profileName: profile.name,
      subject: { label: profile.assetRef?.label ?? null, ref: c.assetRef },
      partyCount: list.length,
      roles: [...new Set(list.map((p) => p.role))],
      state: c.state,
      refused: !!c.rejectedAt,
      postedAt: c.createdAt,
      endsAt: c.noticeEndsAt,
      periodOver: !!c.noticeEndsAt && now * 1000 >= c.noticeEndsAt.getTime(),
      confirmedAt: c.noticeConfirmedAt,
      location: c.noticeLocation ?? null,
      openComplaints: complaints.filter((x) => !x.resolvedAt).length,
      onHold: complaints.some((x) => !x.resolvedAt),
    };
  }

  async complain(id: string, text: string, contact?: string) {
    const c = await this.loadOpen(id);
    const profile = this.profileOf(c);
    if (!profile.noticePeriodDays) throw new BadRequestException('This case has no public notice');
    if (c.state === WorkflowState.NOTARIZED_MINTED || c.state === WorkflowState.REVOKED) throw new ConflictException('The notarization is already done');
    const row = await this.complaints.save(this.complaints.create({ caseId: c.id, text: text.trim(), contact: contact?.trim() || null, resolvedAt: null }));
    await this.log(c.id, 'public', 'COMPLAINT_FILED', { complaintId: row.id });
    return { id: row.id, onHold: true };
  }

  /** The SIMULATED commune: one shared key (COMMUNE_KEY; in development "commune-demo"). Not real. */
  async confirmNotice(id: string, key: string, location: string) {
    const expected = process.env.COMMUNE_KEY || (process.env.NODE_ENV === 'production' ? '' : 'commune-demo');
    if (!expected) throw new ServiceUnavailableException('The commune confirmation is not configured');
    if (key !== expected) throw new ForbiddenException('The commune key is wrong');
    const c = await this.loadOpen(id);
    if (!this.profileOf(c).noticePeriodDays) throw new BadRequestException('This case has no public notice');
    if (c.noticeConfirmedAt) throw new ConflictException('The notice was confirmed already');
    c.noticeConfirmedAt = new Date();
    c.noticeLocation = location.trim();
    await this.cases.save(c);
    await this.log(c.id, 'commune', 'NOTICE_CONFIRMED', { location: c.noticeLocation });
    return this.publicNotice(id);
  }

  async resolveComplaint(id: string, complaintId: string, outcome: 'DISMISSED' | 'UPHELD', note: string, notary: { id: string }) {
    const c = await this.loadOpen(id);
    const row = (await this.complaintsOf(c.id)).find((x) => x.id === complaintId);
    if (!row) throw new NotFoundException('Complaint not found');
    if (row.resolvedAt) throw new ConflictException('This complaint was decided already');
    row.resolvedAt = new Date();
    row.outcome = outcome;
    row.note = note.trim();
    row.resolvedBy = `notary:${notary.id}`;
    await this.complaints.save(row);
    await this.log(c.id, `notary:${notary.id}`, 'COMPLAINT_DECIDED', { complaintId, outcome });
    if (outcome === 'UPHELD') return this.reject(id, `A complaint against the notice was upheld: ${row.note}`, notary);
    return this.view(c, { notary });
  }

  async checksOf(id: string, actor: Actor) {
    const c = await this.load(id);
    this.assertCanRead(c, actor);
    return this.checks.find({ where: { caseId: id } });
  }

  // ---- the life of an issued certificate (amend, cancel, correct, copy, court) -----------------------

  /** The certificate an amendment or cancellation is about, after the rules for who may ask. */
  private async amendmentTarget(profile: CaseProfile, dto: CreateCaseDto): Promise<CaseEntity> {
    if (!dto.amendsCaseId || !dto.amendKind) throw new BadRequestException('Give both the certificate to amend or cancel and what to do with it');
    const orig = await this.cases.findOne({ where: { id: dto.amendsCaseId } });
    if (!orig) throw new NotFoundException('The certificate to amend was not found');
    if (orig.state !== WorkflowState.NOTARIZED_MINTED || orig.cancelledAt) throw new ConflictException('Only a certificate that is in force can be amended or cancelled');
    if (orig.expiresAt && orig.expiresAt.getTime() <= Date.now()) throw new ConflictException('This certificate has expired');
    if (orig.profileId !== profile.id) throw new BadRequestException('An amendment is made under the same kind of transaction as the original');
    const roles = profile.amendRoles;
    const required = (await this.partiesOf(orig.id)).filter((p) => !roles || roles.includes(p.role)).map((p) => p.address);
    const given = dto.parties.map((p) => p.address.toLowerCase());
    const missing = required.filter((a) => !given.includes(a));
    if (missing.length) throw new BadRequestException(`Everyone who signed the original must agree: ${missing.length} of them are not among the parties`);
    return orig;
  }

  /**
   * The original ends: flagged here, and revoked on-chain when the relayer may (that frees its locks).
   * Never silent: when the chain could not be told, the answer says so and why, and the event log keeps it, so an
   * administrator can retry (retryChainRevoke).
   */
  private async endCertificate(orig: CaseEntity, cancelledBy: CaseEntity | null, courtRef: string | null, reason: string, actor: string): Promise<{ revokedOnChain: boolean; onChainError?: string }> {
    orig.cancelledAt = new Date();
    orig.cancelledByCaseId = cancelledBy?.id ?? null;
    orig.courtRef = courtRef;
    let revoked = false;
    let onChainError: string | undefined;
    if (!orig.onChainId) onChainError = 'The case has no record on the chain';
    else if (!this.chain.isConnected) onChainError = 'The blockchain is not available';
    else {
      try {
        if (!(await this.chain.relayerIsAdmin())) onChainError = 'The service key does not hold the administrator role on the contract';
        else {
          await this.chain.revokeRequest(orig.onChainId, reason.slice(0, 200));
          revoked = true;
        }
      } catch (err: any) {
        onChainError = chainErrorMessage(err);
        this.logger.warn(`Could not revoke case ${orig.id} on-chain: ${onChainError}`);
      }
    }
    await this.cases.save(orig);
    await this.log(orig.id, actor, 'CERTIFICATE_ENDED', { by: cancelledBy?.certificateNumber ?? null, courtRef, revokedOnChain: revoked, onChainError: onChainError ?? null, reason: reason.slice(0, 200) });
    return { revokedOnChain: revoked, ...(onChainError ? { onChainError } : {}) };
  }

  async addCorrection(id: string, text: string, notary: { id: string }) {
    const c = await this.load(id);
    if (c.state !== WorkflowState.NOTARIZED_MINTED || c.cancelledAt) throw new ConflictException('Only a certificate that is in force can be corrected');
    const seq = (await this.notes.find({ where: { caseId: c.id, kind: 'CORRECTION' } })).length + 1;
    await this.notes.save(this.notes.create({ caseId: c.id, kind: 'CORRECTION', seq, text: text.trim(), by: `notary:${notary.id}` }));
    await this.log(c.id, `notary:${notary.id}`, 'CORRECTED', { seq });
    return { certificateNumber: c.certificateNumber, correction: seq };
  }

  /** Revoke on a court decision. Administrator only: a notary cannot end a certificate. */
  async courtRevoke(id: string, courtDecision: string, reason: string, admin: { id: string }) {
    const c = await this.load(id);
    if (c.state !== WorkflowState.NOTARIZED_MINTED || c.cancelledAt) throw new ConflictException('Only a certificate that is in force can be revoked');
    const end = await this.endCertificate(c, null, courtDecision.trim(), `Court decision ${courtDecision.trim()}: ${reason.trim()}`, `admin:${admin.id}`);
    return { certificateNumber: c.certificateNumber, courtRef: c.courtRef, ...end };
  }

  /** Revoke for an administrative reason (an error found in the certificate, fraud found by the office...). */
  async adminRevoke(id: string, reason: string, admin: { id: string }) {
    const c = await this.load(id);
    if (c.state !== WorkflowState.NOTARIZED_MINTED || c.cancelledAt) throw new ConflictException('Only a certificate that is in force can be revoked');
    const end = await this.endCertificate(c, null, null, `Administrative revocation: ${reason.trim()}`, `admin:${admin.id}`);
    return { certificateNumber: c.certificateNumber, ...end };
  }

  /**
   * A certificate ended here whose revocation did not reach the chain (key was not admin, node down...) still reads as
   * valid on-chain. This tells the chain again. Fails loudly, with the reason, when it still cannot.
   */
  async retryChainRevoke(id: string, admin: { id: string }) {
    const c = await this.load(id);
    if (!c.cancelledAt) throw new ConflictException('This certificate has not been ended, so there is nothing to send to the chain');
    this.assertChain();
    if (!c.onChainId) throw new ConflictException('The case has no record on the chain');
    if (await this.chain.isRevoked(c.onChainId)) throw new ConflictException('The chain already holds this certificate as revoked');
    if (!(await this.chain.relayerIsAdmin())) throw new ServiceUnavailableException('The service key does not hold the administrator role on the contract, so it cannot revoke');
    try {
      await this.chain.revokeRequest(c.onChainId, `Administrative retry for ${c.certificateNumber ?? c.id}`);
    } catch (err: any) {
      throw new ServiceUnavailableException(`The chain refused the revocation: ${chainErrorMessage(err)}`);
    }
    await this.log(c.id, `admin:${admin.id}`, 'CHAIN_REVOKE_RETRIED', { revokedOnChain: true });
    return { certificateNumber: c.certificateNumber, revokedOnChain: true };
  }

  /** Light rows for the administrator: every certificate with whether the chain agrees that it is revoked. */
  async adminList() {
    const all = await this.cases.find({ order: { createdAt: 'DESC' } });
    return Promise.all(
      all.map(async (c) => {
        let chainRevoked: boolean | null = null;
        if (c.onChainId && this.chain.isConnected && c.cancelledAt) {
          try { chainRevoked = await this.chain.isRevoked(c.onChainId); } catch { chainRevoked = null; }
        }
        return {
          id: c.id,
          certificateNumber: c.certificateNumber ?? null,
          profileId: c.profileId,
          state: c.state,
          onChainId: c.onChainId ?? null,
          createdAt: c.createdAt,
          expiresAt: c.expiresAt,
          rejected: !!c.rejectedAt,
          cancelledAt: c.cancelledAt ?? null,
          courtRef: c.courtRef ?? null,
          /** ended here but the chain still holds it as valid: needs a retry */
          chainOutOfStep: !!c.cancelledAt && chainRevoked === false,
        };
      }),
    );
  }

  /** A certified copy of the notarized document. Only for a certificate in force; a party may ask, the notary needs a reason. */
  async issueCopy(id: string, actor: Actor, reason?: string) {
    const c = await this.load(id);
    this.assertCanRead(c, actor);
    if (c.state !== WorkflowState.NOTARIZED_MINTED || c.cancelledAt) throw new ConflictException('A copy is issued only for a certificate that is in force');
    if (c.expiresAt && c.expiresAt.getTime() <= Date.now()) throw new ConflictException('This certificate has expired');
    if (!actor.citizen && this.profileOf(c).sealedRecord) throw new ForbiddenException('The content of this certificate is confidential: only the person it concerns may have a copy');
    if (this.chain.isConnected && !(await this.chain.isValid(c.onChainId))) throw new ConflictException('The chain no longer holds this certificate as valid');
    let by: string;
    let text: string;
    if (actor.citizen) {
      const me = this.partyOf(await this.partiesOf(c.id), actor);
      by = `party:${me.address}`;
      text = `to the ${me.role.toLowerCase()}`;
    } else {
      if (String(reason ?? '').trim().length < 10) throw new BadRequestException('Say why the copy is issued (at least 10 characters)');
      by = `notary:${actor.notary!.id}`;
      text = reason!.trim();
    }
    const seq = (await this.notes.find({ where: { caseId: c.id, kind: 'COPY' } })).length + 1;
    await this.notes.save(this.notes.create({ caseId: c.id, kind: 'COPY', seq, text, by }));
    await this.log(c.id, by, 'COPY_ISSUED', { seq });
    return { number: `${c.certificateNumber}/BS-${seq}`, certificateNumber: c.certificateNumber, issuedAt: new Date().toISOString() };
  }

  async createCase(dto: CreateCaseDto) {
    const profile = findProfile(dto.profileId);
    if (!profile) throw new NotFoundException(`Unknown transaction type ${dto.profileId}`);
    const problem = checkParties(profile, dto.parties);
    if (problem) throw new BadRequestException(problem);
    // An amendment or cancellation is a NEW case linked to the issued one, agreed by everyone who signed it
    const original = dto.amendsCaseId || dto.amendKind ? await this.amendmentTarget(profile, dto) : null;

    const channel = dto.channel ?? 'E_DIRECT';
    if (!profile.channels.includes(channel)) {
      throw new BadRequestException(`${profile.name} cannot be notarized over the channel ${channel}; allowed: ${profile.channels.join(', ')}`);
    }
    if (dto.needsWitness && !(profile.witnessRole && dto.parties.some((p) => p.role === profile.witnessRole))) {
      throw new BadRequestException(`A witness is required for this case: add a ${profile.witnessRole ?? 'WITNESS'}`);
    }
    if (dto.urgent && !profile.urgentValidityDays) throw new BadRequestException(`${profile.name} has no urgent procedure`);
    if (dto.urgent && dto.expiresAt) throw new BadRequestException('An urgent case has a fixed validity: do not give an end date');

    let expiresAt: Date | null = null;
    if (dto.urgent) {
      expiresAt = new Date(Date.now() + profile.urgentValidityDays! * 86_400_000);
    } else if (dto.expiresAt) {
      expiresAt = new Date(dto.expiresAt);
      if (!(expiresAt.getTime() > Date.now())) throw new BadRequestException('The end of validity must be in the future');
      if (profile.maxValidityDays > 0 && expiresAt.getTime() > Date.now() + profile.maxValidityDays * 86_400_000) {
        throw new BadRequestException(`Validity is limited to ${profile.maxValidityDays} days for ${profile.name}`);
      }
    }
    this.assertChain();
    await this.profiles.ensureRegistered(profile);

    const opener = dto.parties[0];
    const signals = await this.verifyPerson(dto, opener.address, profile, dto.docHash);

    const dup = await this.cases.findOne({ where: { docHash: dto.docHash } });
    if (dup && dup.state !== WorkflowState.REVOKED) throw new ConflictException('This document already has an active notarization request');

    // The asset: named, looked up, and not already under another notarization (whatever that document is)
    const asset = original ? null : this.assetOf(profile, dto.assetRef);
    let openingChecks: CheckRow[] = [];
    if (asset) {
      const sameAsset = await this.cases.find({ where: { assetKey: asset.key } });
      if (sameAsset.some((x) => x.state !== WorkflowState.REVOKED && !x.rejectedAt)) throw new ConflictException('This asset already has an active notarization');
      const out = this.checkAsset(profile, asset.text, [{ role: dto.parties[0].role, did: dto.citizenDid }], false);
      if (out.problem) throw new BadRequestException(out.problem);
      openingChecks = out.rows;
    }

    const proof = await this.zkp.toSolidity(dto.zkpProof);
    const { requestId } = await this.onChain('open', () =>
      this.chain.initiateCase({
        profileId: profileKey(profile),
        docHash: dto.docHash,
        assetKey: asset?.key,
        channel: CHANNEL_INDEX[channel],
        expiresAt: expiresAt ? Math.floor(expiresAt.getTime() / 1000) : 0,
        invitees: dto.parties.map((p) => ({ wallet: p.address, role: roleKey(p.role) })),
        openerDid: dto.citizenDid,
        proof,
      }),
    );

    let noticeEndsAt: Date | null = null;
    if (profile.noticePeriodDays) {
      // The contract fixed the end from the profile at the moment of opening: that is the authority
      const info = await this.chain.getCaseInfo(requestId);
      noticeEndsAt = info.noticeEnd ? new Date(info.noticeEnd * 1000) : null;
    }
    const saved = await this.cases.save(
      this.cases.create({
        noticeEndsAt,
        profileId: profile.id,
        profileVersion: profile.version,
        profileHash: profileHash(profile),
        onChainId: requestId,
        docHash: dto.docHash,
        docName: dto.docName,
        state: WorkflowState.INITIATED,
        expiresAt,
        assetRef: asset?.ref ?? null,
        assetKey: asset?.key ?? null,
        amendsCaseId: original?.id ?? null,
        amendKind: original ? dto.amendKind : null,
        channel,
        urgent: !!dto.urgent,
        needsWitness: !!dto.needsWitness,
      }),
    );
    const rows: CasePartyEntity[] = [];
    for (let i = 0; i < dto.parties.length; i++) {
      const isOpener = i === 0;
      rows.push(
        await this.parties.save(
          this.parties.create({
            caseId: saved.id,
            position: i,
            role: dto.parties[i].role,
            address: dto.parties[i].address.toLowerCase(),
            did: isOpener ? dto.citizenDid : null,
            status: isOpener ? PartyStatus.JOINED : PartyStatus.INVITED,
            commitment: isOpener ? signals[4] : null,
            zkpProofJson: isOpener ? JSON.stringify(dto.zkpProof.proof) : null,
            publicSignals: isOpener ? signals.join(',') : null,
            videoRoomId: randomBytes(8).toString('hex'),
            joinedAt: isOpener ? new Date() : null,
          }),
        ),
      );
    }
    await this.keepChecks(saved.id, openingChecks, `party:${rows[0].address}`);
    await this.log(saved.id, `party:${rows[0].address}`, 'CASE_OPENED', { profile: `${profile.id}@${profile.version}`, parties: rows.length, onChainId: requestId });
    const me = { citizen: { requestId: saved.id, address: rows[0].address, roomId: rows[0].videoRoomId } };
    return { ...(await this.view(saved, me)), citizenToken: this.tokenFor(saved, rows[0]) };
  }

  /** Public, minimal: what an invited person needs to know to take their seat (no DIDs, no proofs). */
  async invitation(id: string) {
    const c = await this.load(id);
    const profile = findProfile(c.profileId);
    const list = await this.partiesOf(c.id);
    return {
      id: c.id,
      profileId: c.profileId,
      profileName: profile?.name ?? c.profileId,
      docHash: c.docHash,
      docName: c.docName,
      state: c.state,
      expiresAt: c.expiresAt,
      seats: list.map((p) => ({ position: p.position, role: p.role, address: p.address, status: p.status })),
    };
  }

  async joinCase(id: string, dto: JoinCaseDto) {
    const c = await this.loadOpen(id);
    if (c.state !== WorkflowState.INITIATED) throw new BadRequestException('Nobody can join this case any more');
    const profile = this.profileOf(c);
    this.assertChain();
    const list = await this.partiesOf(c.id);
    const seat = list.find((p) => p.address === dto.citizenAddress.toLowerCase());
    if (!seat) throw new ForbiddenException('This wallet is not invited to this case');
    if (seat.status === PartyStatus.JOINED) throw new ConflictException('This party has already joined');

    const signals = await this.verifyPerson(dto, seat.address, profile, c.docHash);
    if (list.some((p) => p.commitment && p.commitment === signals[4])) {
      throw new BadRequestException('The same person cannot take two seats of one case');
    }
    if (profile.assetRef && c.assetRef) {
      const out = this.checkAsset(profile, `${profile.assetRef.kind}:${c.assetRef}`, [{ role: seat.role, did: dto.citizenDid }], false);
      await this.keepChecks(c.id, out.rows, `party:${seat.address}`);
      if (out.problem) throw new BadRequestException(out.problem);
    }
    const proof = await this.zkp.toSolidity(dto.zkpProof);
    await this.onChain('join', () => this.chain.joinCase(c.onChainId, seat.address, dto.citizenDid, proof));

    seat.did = dto.citizenDid;
    seat.status = PartyStatus.JOINED;
    seat.commitment = signals[4];
    seat.zkpProofJson = JSON.stringify(dto.zkpProof.proof);
    seat.publicSignals = signals.join(',');
    seat.joinedAt = new Date();
    await this.parties.save(seat);
    await this.log(c.id, `party:${seat.address}`, 'PARTY_JOINED', { role: seat.role, position: seat.position });
    const me = { citizen: { requestId: c.id, address: seat.address, roomId: seat.videoRoomId } };
    return { ...(await this.view(c, me)), citizenToken: this.tokenFor(c, seat) };
  }

  // ---- notary: verification of everyone (one session per party) --------------------------------

  /**
   * Seal the video session of every party. Each party has their own room with the notary; the evidence comes
   * from the server's session ledger. One hash over all of them goes on-chain.
   */
  async recordVideoSession(id: string, notary: { id: string }) {
    const c = await this.loadOpen(id);
    if (c.state !== WorkflowState.INITIATED) throw new BadRequestException('Invalid state transition to VIDEO_VERIFIED');
    this.assertChain();
    const list = await this.partiesOf(c.id);
    const missing = list.filter((p) => p.status !== PartyStatus.JOINED);
    if (missing.length) throw new BadRequestException(`${missing.length} invited party(ies) have not joined yet`);

    const seals: { position: number; hash: string; start: number; end: number }[] = [];
    for (const p of list) {
      const seal = await this.sessions.seal(p.videoRoomId, { requestId: c.id, docHash: c.docHash, citizenDid: p.did, notaryId: notary.id });
      p.videoSessionHash = seal.videoSessionHash;
      seals.push({ position: p.position, hash: seal.videoSessionHash, start: seal.startedAtUnix, end: seal.endedAtUnix });
    }
    const combined = '0x' + createHash('sha256').update(JSON.stringify(seals.map(({ position, hash }) => ({ position, hash })))).digest('hex');
    const start = Math.min(...seals.map((s) => s.start));
    const end = Math.max(...seals.map((s) => s.end));

    await this.onChain('record video', () => this.chain.recordVideoSession(c.onChainId, combined, start, end));
    for (const p of list) await this.parties.save(p);
    c.videoSessionHash = combined;
    c.state = WorkflowState.VIDEO_VERIFIED;
    await this.cases.save(c);
    await this.log(c.id, `notary:${notary.id}`, 'VIDEO_SEALED', { sessions: seals.length, videoSessionHash: combined });
    return this.view(c, { notary });
  }

  // ---- parties sign the document ---------------------------------------------------------------

  private async signingMessage(c: CaseEntity, position: number) {
    const domain = await this.chain.getSigningDomain();
    return { domain, types: PARTY_SIGN_TYPES, message: { requestId: c.onChainId, partyIndex: position, docHash: c.docHash, profileHash: c.profileHash } };
  }

  private async pagesMessage(c: CaseEntity, position: number, pages: string[]) {
    const domain = await this.chain.getSigningDomain();
    return { domain, types: PAGES_TYPES, message: { requestId: c.onChainId, partyIndex: position, docHash: c.docHash, pageHashes: pages } };
  }

  /** The exact EIP-712 message this party signs, and whether it is their turn. */
  async signingInfo(id: string, actor: Actor) {
    const c = await this.load(id);
    this.assertCanRead(c, actor);
    const list = await this.partiesOf(c.id);
    const me = this.partyOf(list, actor);
    const sigs = await this.signatures.find({ where: { caseId: c.id } });
    const profile = this.profileOf(c);
    const open = c.state === WorkflowState.VIDEO_VERIFIED && !!c.ipfsCid;
    const alreadySigned = sigs.some((s) => s.position === me.position);
    const yourTurn = open && !alreadySigned && (profile.signing === 'PARALLEL' || sigs.length === me.position);
    this.assertChain();
    const photoTaken = !!(await this.evidence.findOne({ where: { caseId: c.id, position: me.position, kind: PHOTO } }));
    const pages = profile.signPerPage && c.pageHashes ? (JSON.parse(c.pageHashes) as string[]) : null;
    return {
      position: me.position, role: me.role, open, alreadySigned, yourTurn, photoTaken,
      typedData: await this.signingMessage(c, me.position),
      ...(pages ? { pages: { count: pages.length, hashes: pages }, pagesTypedData: await this.pagesMessage(c, me.position, pages) } : {}),
    };
  }

  async submitPartySignature(id: string, signature: string, actor: Actor, pagesSignature?: string) {
    const c = await this.loadOpen(id);
    this.assertCanRead(c, actor);
    const profile = this.profileOf(c);
    if (!profile.partySignatures) throw new BadRequestException('This kind of transaction has no party signatures');
    if (c.state !== WorkflowState.VIDEO_VERIFIED) throw new BadRequestException('Signing opens after the notary has verified every party');
    if (!c.ipfsCid) throw new BadRequestException('The document has not been uploaded, so there is nothing to read and sign yet');
    const held = await this.noticeBlock(c, profile);
    if (held) throw new ConflictException(held);
    const list = await this.partiesOf(c.id);
    const me = this.partyOf(list, actor);
    const sigs = await this.signatures.find({ where: { caseId: c.id } });
    if (sigs.some((s) => s.position === me.position)) throw new ConflictException('You have already signed');
    if (profile.signing === 'SEQUENTIAL' && sigs.length !== me.position) {
      throw new BadRequestException('It is not your turn to sign: the parties before you must sign first');
    }
    if (!(await this.evidence.findOne({ where: { caseId: c.id, position: me.position, kind: PHOTO } }))) {
      throw new BadRequestException('Take a photo of yourself at the moment of signing first: it is required for every party');
    }
    this.assertChain();

    if (profile.signPerPage) {
      const pages: string[] = c.pageHashes ? JSON.parse(c.pageHashes) : [];
      if (!pagesSignature) throw new BadRequestException('Acknowledge every page of the document: sign the list of pages as well');
      const pm = await this.pagesMessage(c, me.position, pages);
      let who: string;
      try {
        who = verifyTypedData(pm.domain, pm.types, pm.message, pagesSignature);
      } catch {
        throw new BadRequestException('Invalid page acknowledgement');
      }
      if (who.toLowerCase() !== me.address) throw new BadRequestException('The page acknowledgement is not from your wallet');
    }

    const { domain, types, message } = await this.signingMessage(c, me.position);
    let signer: string;
    try {
      signer = verifyTypedData(domain, types, message, signature);
    } catch {
      throw new BadRequestException('Invalid signature');
    }
    if (signer.toLowerCase() !== me.address) throw new BadRequestException('The signature is not from your wallet');

    await this.onChain('party signature', () => this.chain.submitPartySignature(c.onChainId, me.position, signature));
    await this.signatures.save(this.signatures.create({ caseId: c.id, position: me.position, address: me.address, docHash: c.docHash, signature, pagesSignature: pagesSignature ?? null }));
    await this.log(c.id, `party:${me.address}`, 'PARTY_SIGNED', { position: me.position, role: me.role });
    return this.view(c, actor);
  }

  // ---- the signer's photo (Điều 46 NĐ104) -------------------------------------------------------

  /** Sniff the real format from the first bytes: the client's Content-Type is not trusted. */
  private imageMime(b: Buffer): string | null {
    if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    return null;
  }

  async addSigningPhoto(id: string, file: { buffer: Buffer }, actor: Actor) {
    const c = await this.loadOpen(id);
    this.assertCanRead(c, actor);
    const me = this.partyOf(await this.partiesOf(c.id), actor);
    if (c.state !== WorkflowState.VIDEO_VERIFIED) throw new BadRequestException('The photo is taken when signing opens, after the video check');
    if (await this.signatures.findOne({ where: { caseId: c.id, position: me.position } })) throw new ConflictException('You have signed already: the photo can no longer change');
    if (!file?.buffer?.length) throw new BadRequestException('No photo provided');
    if (file.buffer.length > MAX_PHOTO) throw new BadRequestException('The photo is too large (3 MB at most)');
    const mime = this.imageMime(file.buffer);
    if (!mime) throw new BadRequestException('The photo must be a JPEG or PNG image');

    const stored = await this.storage.put(file.buffer, `case:${c.id}:photo:${me.position}`);
    const row = (await this.evidence.findOne({ where: { caseId: c.id, position: me.position, kind: PHOTO } })) ?? this.evidence.create({ caseId: c.id, position: me.position, kind: PHOTO });
    row.mime = mime;
    row.size = file.buffer.length;
    row.sha256 = '0x' + createHash('sha256').update(file.buffer).digest('hex');
    row.storageRef = stored.cid;
    await this.evidence.save(row);
    await this.log(c.id, `party:${me.address}`, 'SIGNING_PHOTO', { position: me.position, sha256: row.sha256 });
    return { position: me.position, sha256: row.sha256, size: row.size };
  }

  /** The notary may look at every party's photo; a party only at their own. */
  async readSigningPhoto(id: string, position: number, actor: Actor): Promise<{ bytes: Buffer; mime: string }> {
    const c = await this.load(id);
    this.assertCanRead(c, actor);
    if (actor.citizen && this.partyOf(await this.partiesOf(c.id), actor).position !== position) throw new ForbiddenException('You can only see your own photo');
    const row = await this.evidence.findOne({ where: { caseId: c.id, position, kind: PHOTO } });
    if (!row) throw new NotFoundException('No photo for this party');
    try {
      return { bytes: await this.storage.get(row.storageRef, `case:${c.id}:photo:${position}`), mime: row.mime };
    } catch (err: any) {
      this.logger.error(`Photo read failed for case ${id}: ${err.message}`);
      throw new ServiceUnavailableException('The stored photo could not be read or failed its integrity check');
    }
  }

  // ---- refusal with a reason (Điều 42(2) Luật CC) ------------------------------------------------

  /**
   * The notary refuses to notarize (the transaction is illegal, a party lacks capacity, there are signs of coercion…).
   * The reason is kept and shown to the parties. There is no contract function that cancels an open request, so the
   * request stays open on-chain; the case simply takes no more steps here and never reaches the mint.
   */
  async reject(id: string, reason: string, notary: { id: string }) {
    const c = await this.load(id);
    if (c.rejectedAt) throw new ConflictException('This case has been refused already');
    if (c.state === WorkflowState.NOTARIZED_MINTED || c.state === WorkflowState.REVOKED) throw new BadRequestException('A certificate was already issued: it can only be revoked');
    const text = String(reason ?? '').trim();
    if (text.length < 10) throw new BadRequestException('Give the reason for refusing (at least 10 characters)');
    c.rejectedAt = new Date();
    c.rejectReason = text.slice(0, 1000);
    // Free the document and asset locks on-chain when the relayer may (it needs the admin role); otherwise they stay until an admin revokes
    let released = false;
    try {
      if (c.onChainId && this.chain.isConnected && (await this.chain.relayerIsAdmin())) {
        await this.chain.revokeRequest(c.onChainId, `Refused by the notary: ${c.rejectReason}`.slice(0, 200));
        c.state = WorkflowState.REVOKED;
        released = true;
      }
    } catch (err: any) {
      this.logger.warn(`Could not free the on-chain locks of case ${c.id}: ${err.message}`);
    }
    await this.cases.save(c);
    await this.log(c.id, `notary:${notary.id}`, 'REJECTED', { reason: c.rejectReason, locksReleased: released });
    return this.view(c, { notary });
  }

  // ---- notary: seal and mint ---------------------------------------------------------------------

  async submitSignature(id: string, notary: { id: string; did: string; address: string }) {
    const c = await this.loadOpen(id);
    if (c.state !== WorkflowState.VIDEO_VERIFIED) throw new BadRequestException('Invalid state transition to SIGNED_CA');
    const profile = this.profileOf(c);
    const list = await this.partiesOf(c.id);
    const sigs = await this.signatures.find({ where: { caseId: c.id } });
    if (profile.partySignatures && sigs.length !== list.length) {
      throw new BadRequestException(`Not all parties have signed (${sigs.length} of ${list.length})`);
    }
    if (!c.ipfsCid) throw new BadRequestException('The document has not been uploaded yet');
    this.assertChain();
    if (profile.assetRef && c.assetRef) {
      // The state of the asset can change while the case is open (a restraint may arrive): ask again before sealing
      const out = this.checkAsset(profile, `${profile.assetRef.kind}:${c.assetRef}`, list, true);
      await this.keepChecks(c.id, out.rows, `notary:${notary.id}`);
      if (out.problem) {
        await this.log(c.id, `notary:${notary.id}`, 'CHECKS_BLOCKED_SEAL', { problem: out.problem });
        throw new BadRequestException(out.problem);
      }
    }

    const held = await this.noticeBlock(c, profile);
    if (held) throw new ConflictException(held);
    const missing = await this.missingAttestations(c, profile);
    if (missing.length) throw new BadRequestException(`The notary has not yet stated: ${missing.join(', ')}`);

    const caProvider = await this.pki.caOfNotary(notary.id);
    if (!caProvider) throw new BadRequestException('No certificate for this notary');
    const root = partiesRoot(list.map((p) => ({ address: p.address, role: p.role, commitment: p.commitment })));
    // 1. the notary office's seal over the same facts; 2. the notary's signature, which commits to that seal
    const orgPayload: OrgSealPayload = {
      v: 1,
      requestId: c.id,
      docHash: c.docHash,
      profileHash: c.profileHash,
      partiesRoot: root,
      orgDid: this.pki.orgDidOf(notary.id),
      caProvider,
      signedAt: new Date().toISOString(),
    };
    const orgSeal = await this.pki.signAsOrg(notary.id, orgPayload);
    const orgCheck = await this.pki.validateOrgSeal(orgSeal, { requestId: c.id, docHash: c.docHash, profileHash: c.profileHash, partiesRoot: root });
    if (!orgCheck.valid) {
      this.logger.error(`Office seal self-check failed: ${orgCheck.errors.join('; ')}`);
      throw new BadRequestException('Invalid office seal');
    }
    const orgSealHash = sha256Hex(orgSeal.signature);

    const payload: SignedPayload = {
      v: 1,
      requestId: c.id,
      docHash: c.docHash,
      videoSessionHash: c.videoSessionHash,
      citizenDid: list[0].did,
      notaryDid: notary.did,
      caProvider,
      signedAt: new Date().toISOString(),
      profileHash: c.profileHash,
      partiesRoot: root,
      orgSealHash,
    };
    const envelope = await this.pki.signAsNotary(notary.id, payload);
    const check = await this.pki.validateEnvelope(envelope, {
      requestId: c.id,
      docHash: c.docHash,
      videoSessionHash: c.videoSessionHash,
      citizenDid: list[0].did,
      profileHash: c.profileHash,
      partiesRoot: root,
      orgSealHash,
    });
    if (!check.valid) {
      this.logger.error(`Signature self-check failed: ${check.errors.join('; ')}`);
      throw new BadRequestException('Invalid CA Signature');
    }
    // 3. a trusted time over the notary's signature
    const timestamp = await this.pki.timestamp(sha256Hex(envelope.signature));
    const tsCheck = await this.pki.validateTimestamp(timestamp, { digest: sha256Hex(envelope.signature), notBefore: payload.signedAt });
    if (!tsCheck.valid) {
      this.logger.error(`Time-stamp self-check failed: ${tsCheck.errors.join('; ')}`);
      throw new BadRequestException('Invalid time-stamp');
    }

    await this.onChain('notary signature', () => this.chain.submitCASignature(c.onChainId, envelope.signature, notary.did));
    c.caSignature = envelope.signature;
    c.caEnvelope = JSON.stringify(envelope);
    c.orgSeal = JSON.stringify(orgSeal);
    c.timestampToken = JSON.stringify(timestamp);
    c.notaryDid = notary.did;
    c.notaryAddress = notary.address;
    c.partiesRoot = root;
    c.state = WorkflowState.SIGNED_CA;
    await this.cases.save(c);
    await this.log(c.id, `notary:${notary.id}`, 'NOTARY_SIGNED', { partiesRoot: root, orgSealHash, timestamp: timestamp.payload.genTime });
    return this.view(c, { notary });
  }

  async mintNotarization(id: string, notary: { id: string }) {
    const c = await this.loadOpen(id);
    if (c.state !== WorkflowState.SIGNED_CA) throw new BadRequestException('Invalid state transition to MINTED');
    if (!c.ipfsCid) throw new BadRequestException('The document has not been uploaded yet');
    if (!c.orgSeal || !c.timestampToken) throw new BadRequestException('The certificate needs both the notary signature and the office seal, with a time-stamp');
    this.assertChain();

    const { tokenId } = await this.onChain('mint', () => this.chain.mintNotarization(c.onChainId, c.ipfsCid));
    c.sbtTokenId = tokenId;
    c.state = WorkflowState.NOTARIZED_MINTED;

    // The contract computed the parties root itself from what each party proved: it must equal the one the notary signed
    const info = await this.chain.getCaseInfo(c.onChainId);
    if (info.partiesRoot.toLowerCase() !== (c.partiesRoot ?? '').toLowerCase()) {
      this.logger.error(`Case ${c.id}: parties root on-chain ${info.partiesRoot} differs from the signed one ${c.partiesRoot}`);
      await this.log(c.id, 'system', 'PARTIES_ROOT_MISMATCH', { onChain: info.partiesRoot, signed: c.partiesRoot });
    }
    const saved = await this.saveWithCertificateNumber(c);
    await this.log(c.id, `notary:${notary.id}`, 'MINTED', { tokenId, certificateNumber: saved.certificateNumber });
    await this.deliver(saved);
    if (saved.amendsCaseId && saved.amendKind === 'CANCEL') {
      const orig = await this.cases.findOne({ where: { id: saved.amendsCaseId } });
      if (orig && !orig.cancelledAt) await this.endCertificate(orig, saved, null, `Cancelled by certificate ${saved.certificateNumber}`, `notary:${notary.id}`);
    }
    return this.view(saved, { notary });
  }

  /**
   * Hand the electronic certificate to every party (Điều 52 NĐ104). SIMULATED: no mail is sent; each delivery is
   * recorded as an event with the public link and the number, which is what a real mailer would carry.
   */
  private async deliver(c: CaseEntity) {
    const base = (process.env.PUBLIC_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
    const verifyUrl = `${base}/verify?q=${encodeURIComponent(c.certificateNumber!)}`;
    for (const p of await this.partiesOf(c.id)) {
      await this.log(c.id, 'system', 'CERTIFICATE_DELIVERED', { to: p.address, role: p.role, certificateNumber: c.certificateNumber, verifyUrl, simulated: true });
    }
  }

  /** The next free number of the year over BOTH tables (the original flow and cases share the CC-<year>-<seq> space). */
  private async nextCertificateNumber(): Promise<string> {
    const prefix = `CC-${new Date().getFullYear()}-`;
    const rows: { n: string | null }[] = await this.cases.manager.query(
      `SELECT MAX(n) AS n FROM (SELECT "certificateNumber" AS n FROM "cases" WHERE "certificateNumber" LIKE ? UNION ALL SELECT "certificateNumber" AS n FROM "notarization_requests" WHERE "certificateNumber" LIKE ?)`,
      [`${prefix}%`, `${prefix}%`],
    );
    const last = rows[0]?.n;
    const seq = last ? parseInt(last.slice(prefix.length), 10) + 1 : 1;
    return `${prefix}${String(seq).padStart(6, '0')}`;
  }

  private async saveWithCertificateNumber(c: CaseEntity) {
    if (c.certificateNumber) return this.cases.save(c);
    for (let attempt = 0; ; attempt++) {
      c.certificateNumber = await this.nextCertificateNumber();
      try {
        return await this.cases.save(c);
      } catch (err: any) {
        if (!/UNIQUE|unique|duplicate/i.test(err?.message || '') || attempt >= 5) {
          c.certificateNumber = null;
          throw err;
        }
      }
    }
  }

  // ---- the document ------------------------------------------------------------------------------

  async storeDocument(id: string, file: { buffer: Buffer }, actor: Actor) {
    const c = await this.loadOpen(id);
    this.assertCanRead(c, actor);
    if (actor.citizen) this.partyOf(await this.partiesOf(c.id), actor);
    if (!OPEN_FOR_DOCUMENT.includes(c.state)) throw new BadRequestException('This case no longer accepts the document');
    if (c.ipfsCid) throw new ConflictException('The document for this case was already uploaded');
    if (!file?.buffer?.length) throw new BadRequestException('No file provided');
    const hash = '0x' + createHash('sha256').update(file.buffer).digest('hex');
    if (hash !== c.docHash) throw new BadRequestException('This file is not the document the case was created for (hash mismatch)');
    let pages: string[] | null = null;
    if (this.profileOf(c).signPerPage) {
      try {
        pages = await pageHashesOf(file.buffer);
      } catch (e: any) {
        throw new BadRequestException(e.message?.startsWith('A document') ? e.message : 'The document could not be read page by page: send a valid PDF or an image');
      }
    }
    const stored = await this.storage.put(file.buffer, `case:${c.id}`);
    c.pageHashes = pages ? JSON.stringify(pages) : null;
    c.ipfsCid = stored.cid;
    c.docSize = file.buffer.length;
    c.docBackend = stored.backend;
    await this.cases.save(c);
    await this.log(c.id, actor.notary ? `notary:${actor.notary.id}` : `party:${actor.citizen!.address}`, 'DOCUMENT_STORED', { size: c.docSize });
    return this.view(c, actor);
  }

  async readDocument(id: string, actor: Actor): Promise<Buffer> {
    const c = await this.load(id);
    this.assertCanRead(c, actor);
    if (actor.citizen) this.partyOf(await this.partiesOf(c.id), actor);
    if (!c.ipfsCid) throw new NotFoundException('No document has been uploaded for this case');
    try {
      return await this.storage.get(c.ipfsCid, `case:${c.id}`);
    } catch (err: any) {
      this.logger.error(`Document read failed for case ${id}: ${err.message}`);
      throw new ServiceUnavailableException('The stored document could not be read or failed its integrity check');
    }
  }

  // ---- reads -------------------------------------------------------------------------------------

  async getCase(id: string, actor?: Actor) {
    const c = await this.load(id);
    this.assertCanRead(c, actor);
    return this.view(c, actor);
  }

  /** For a party's room page: the case and which seat the token holder occupies. */
  async getByRoom(roomId: string, actor?: Actor) {
    const seat = await this.parties.findOne({ where: { videoRoomId: roomId } });
    if (!seat) throw new NotFoundException('No case for this room');
    const c = await this.load(seat.caseId);
    this.assertCanRead(c, actor);
    if (actor?.citizen && actor.citizen.roomId !== roomId) throw new ForbiddenException('This room belongs to another party');
    return { ...(await this.view(c, actor)), room: { position: seat.position, role: seat.role } };
  }

  async list() {
    const all = await this.cases.find({ order: { createdAt: 'DESC' } });
    return Promise.all(all.map((c) => this.view(c, { notary: { id: 'list' } })));
  }

  async eventsOf(id: string, actor: Actor) {
    const c = await this.load(id);
    this.assertCanRead(c, actor);
    return this.events.find({ where: { caseId: id }, order: { id: 'ASC' } });
  }

  // ---- public verification --------------------------------------------------------------------------

  private async checkOrgSeal(c: CaseEntity, envelope: CaEnvelope) {
    if (!c.orgSeal) return { valid: false, errors: ['The office seal is missing: a notary signature alone does not make a valid certificate'] };
    try {
      const seal: OrgSealEnvelope = JSON.parse(c.orgSeal);
      const r = await this.pki.validateOrgSeal(seal, { requestId: c.id, docHash: c.docHash, profileHash: c.profileHash, partiesRoot: c.partiesRoot });
      if (envelope.payload.orgSealHash !== sha256Hex(seal.signature)) r.errors.push('The notary signature does not cover this office seal');
      return { valid: r.errors.length === 0, errors: r.errors, signer: r.signer };
    } catch {
      return { valid: false, errors: ['The stored office seal could not be read'] };
    }
  }

  private async checkTimestamp(c: CaseEntity, envelope: CaEnvelope) {
    if (!c.timestampToken) return { valid: false, errors: ['The time-stamp is missing'] };
    try {
      const token: TimestampToken = JSON.parse(c.timestampToken);
      const r = await this.pki.validateTimestamp(token, { digest: sha256Hex(envelope.signature), notBefore: envelope.payload.signedAt });
      return { valid: r.valid, errors: r.errors, genTime: r.genTime, simulated: true };
    } catch {
      return { valid: false, errors: ['The stored time-stamp could not be read'] };
    }
  }

  /** Verify a case certificate by its public number (CC-2026-000001). */
  async verify(input: string) {
    if (!CERTIFICATE_NUMBER_RE.test(input)) throw new NotFoundException(`No notarization found for ${input}`);
    const c = await this.cases.findOne({ where: { certificateNumber: input.toUpperCase() } });
    if (!c || !c.sbtTokenId) throw new NotFoundException(`No notarization found for certificate ${input}`);
    const list = await this.partiesOf(c.id);
    const profile = findProfile(c.profileId);

    let valid = c.state === WorkflowState.NOTARIZED_MINTED && (!c.expiresAt || c.expiresAt.getTime() > Date.now());
    let source: 'blockchain' | 'database' = 'database';
    let record: any = null;
    let onChainSignature: string | undefined;
    if (this.chain.isConnected) {
      try {
        const sbt = await this.chain.getSBTRecord(c.sbtTokenId);
        if (!sbt || String(sbt.docHash).toLowerCase() !== c.docHash.toLowerCase()) {
          throw new NotFoundException(`Certificate ${input} is not recorded on the current blockchain`);
        }
        record = sbt;
        onChainSignature = sbt.notarySignature;
        valid = (await this.chain.isValid(c.onChainId)) && sbt.status === 'ACTIVE';
        source = 'blockchain';
      } catch (err: any) {
        if (err instanceof NotFoundException) throw err;
        this.logger.warn(`On-chain lookup failed: ${err.message}`);
      }
    }
    if (!record) {
      record = {
        docHash: c.docHash,
        videoSessionHash: c.videoSessionHash,
        ipfsCid: c.ipfsCid,
        notaryDid: c.notaryDid,
        citizenDid: list[0]?.did,
        documentType: profile?.name ?? c.profileId,
        digitalTimestamp: c.updatedAt,
        status: c.state,
        legalReference: 'Luật Công chứng 2024',
      };
    }

    valid = valid && !c.cancelledAt;
    const hidden = !!profile?.sealedRecord;
    const notes = await this.notes.find({ where: { caseId: c.id } });
    const issued = (await this.cases.find({ where: { amendsCaseId: c.id } })).filter((x) => x.state === WorkflowState.NOTARIZED_MINTED && x.certificateNumber);
    const canceller = c.cancelledByCaseId ? await this.cases.findOne({ where: { id: c.cancelledByCaseId } }) : null;
    const amended = c.amendsCaseId ? await this.cases.findOne({ where: { id: c.amendsCaseId } }) : null;

    let caValidation: any = null;
    if (c.caEnvelope) {
      try {
        const envelope: CaEnvelope = JSON.parse(c.caEnvelope);
        let orgSealHash: string | undefined;
        try {
          orgSealHash = c.orgSeal ? sha256Hex((JSON.parse(c.orgSeal) as OrgSealEnvelope).signature) : undefined;
        } catch { /* reported below */ }
        caValidation = await this.pki.validateEnvelope(envelope, {
          requestId: c.id,
          docHash: c.docHash,
          videoSessionHash: c.videoSessionHash,
          citizenDid: list[0]?.did,
          profileHash: c.profileHash,
          partiesRoot: c.partiesRoot,
          orgSealHash,
        });
        // A certificate needs BOTH signatures. A notary signature on its own is not enough, whatever else checks out.
        const orgSeal = await this.checkOrgSeal(c, envelope);
        const timestamp = await this.checkTimestamp(c, envelope);
        caValidation.orgSeal = orgSeal;
        caValidation.timestamp = timestamp;
        if (!orgSeal.valid || !timestamp.valid) {
          caValidation.valid = false;
          caValidation.errors = [...caValidation.errors, ...orgSeal.errors, ...timestamp.errors];
        }
        if (onChainSignature !== undefined) {
          caValidation.matchesOnChain = String(onChainSignature).replace(/^0x/, '').toLowerCase() === envelope.signature.toLowerCase();
          if (!caValidation.matchesOnChain) {
            caValidation.valid = false;
            caValidation.errors = [...caValidation.errors, 'Signature differs from the one recorded on-chain'];
          }
        }
      } catch {
        caValidation = { valid: false, errors: ['Stored signature could not be read'] };
      }
    }
    const videoSessions = await Promise.all(list.map((p) => this.sessions.getEvidence(p.videoRoomId)));
    const sigs = await this.signatures.find({ where: { caseId: c.id } });
    // A sealed record (a will) says only that a valid certificate exists: no type, no person, no document location
    return {
      source,
      tokenId: c.sbtTokenId,
      certificateNumber: c.certificateNumber,
      record: hidden ? { ...record, documentType: 'SEALED', citizenDid: null, ipfsCid: null } : record,
      valid,
      caValidation,
      videoSession: hidden ? null : (videoSessions[0] ?? null),
      case: {
        cancelled: c.cancelledAt ? { at: c.cancelledAt, by: canceller?.certificateNumber ?? null, court: c.courtRef ?? null } : null,
        amendments: issued.map((x) => ({ kind: x.amendKind, certificateNumber: x.certificateNumber })),
        amends: amended ? { certificateNumber: amended.certificateNumber, kind: c.amendKind } : null,
        // The text of a correction can reveal the content: a sealed record shows only how many there are
        corrections: hidden ? [] : notes.filter((n) => n.kind === 'CORRECTION').map((n) => ({ text: n.text, at: n.createdAt })),
        correctionCount: notes.filter((n) => n.kind === 'CORRECTION').length,
        copiesIssued: notes.filter((n) => n.kind === 'COPY').length,
        sealed: hidden,
        channel: c.channel,
        urgent: c.urgent,
        profileId: hidden ? null : c.profileId,
        profileVersion: c.profileVersion,
        profileHash: c.profileHash,
        partiesRoot: c.partiesRoot,
        expiresAt: c.expiresAt,
        expired: !!c.expiresAt && c.expiresAt.getTime() <= Date.now(),
        // Roles and whether each party signed: who the parties are is not public
        parties: hidden ? [] : list.map((p) => ({ role: p.role, signed: sigs.some((s) => s.position === p.position) })),
        partyCount: list.length,
        videoSessions: videoSessions.filter(Boolean).length,
        // The asset itself is not shown; only that the registry was consulted and that pages were acknowledged
        assetChecked: !!c.assetKey,
        pageCount: c.pageHashes ? (JSON.parse(c.pageHashes) as string[]).length : 0,
        pagesAcknowledged: sigs.filter((x) => !!x.pagesSignature).length,
      },
    };
  }
}
