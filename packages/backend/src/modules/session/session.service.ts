import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils';
import * as fs from 'fs';
import * as path from 'path';
import { SessionEntity } from '../../entities/session.entity';
import { StorageService } from '../storage/storage.service';

export type Role = 'citizen' | 'notary';

interface Interval { role: Role; joinedAt: string; leftAt?: string }
interface Ledger { count: number; bytes: number; head: string }
type Ledgers = Partial<Record<Role, Ledger>>;

export interface SealedRecord {
  v: 1;
  roomId: string;
  requestId: string;
  docHash: string;
  citizenDid: string;
  notary: { id: string; did: string };
  startedAt: string;
  endedAt: string;
  overlapSeconds: number;
  recordings: Ledgers;
}

export interface SealResult {
  videoSessionHash: string; // 0x… sha256 of the canonical sealed record
  record: SealedRecord;
  startedAtUnix: number;
  endedAtUnix: number;
}

const GENESIS = '00'.repeat(32);

const sortKeys = (o: any): any =>
  typeof o !== 'object' || o === null
    ? o
    : Array.isArray(o)
      ? o.map(sortKeys)
      : Object.keys(o).sort().reduce((r: any, k) => ((r[k] = sortKeys(o[k])), r), {});

const u32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

/** head' = sha256(head || sha256(chunk) || index) : reordering, dropping or editing any chunk changes the head. */
export function chainStep(headHex: string, chunk: Uint8Array, index: number): { chunkHash: string; head: string } {
  const chunkHash = sha256(chunk);
  return { chunkHash: bytesToHex(chunkHash), head: bytesToHex(sha256(concatBytes(hexToBytes(headHex), chunkHash, u32(index)))) };
}

/**
 * Server-side evidence of the video verification session. Nothing here is taken from client claims:
 *  - presence (who was connected, and when) is recorded by the signaling server from authenticated joins
 *  - recording chunks are uploaded to the server, which hashes and stores them itself and chains the hashes
 *  - the session hash is the hash of a record binding the room, request, document, parties, time and both chains
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private locks = new Map<string, Promise<unknown>>();

  constructor(
    @InjectRepository(SessionEntity) private sessionRepo: Repository<SessionEntity>,
    private config: ConfigService,
    private storage: StorageService,
  ) {}

  private get recordingsDir(): string {
    return path.resolve(String(this.config.get('video.recordingsDir') ?? './recordings'));
  }
  private get minSeconds(): number {
    return Number(this.config.get('video.minSessionSeconds') ?? 10);
  }
  private get maxChunk(): number {
    return Number(this.config.get('video.maxChunkBytes') ?? 20 * 1024 * 1024);
  }

  private chunkFile(dir: string, role: Role, index: number) {
    return path.join(dir, `${role}-${String(index).padStart(6, '0')}.webm.enc`);
  }
  private chunkContext(roomId: string, role: Role, index: number) {
    return `rec:${roomId}:${role}:${index}`;
  }

  /** Serialise read-modify-write per room so concurrent joins/chunks cannot lose updates. */
  private async withLock<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(roomId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    this.locks.set(roomId, next);
    try {
      return await next;
    } finally {
      if (this.locks.get(roomId) === next) this.locks.delete(roomId);
    }
  }

  private async getOrCreate(roomId: string): Promise<SessionEntity> {
    let s = await this.sessionRepo.findOne({ where: { roomId } });
    if (!s) s = await this.sessionRepo.save(this.sessionRepo.create({ roomId, isActive: true, startedAt: new Date() }));
    return s;
  }

  // ---- presence -------------------------------------------------------------------------------

  async recordJoin(roomId: string, role: Role, who: { notaryId?: string; notaryDid?: string; address?: string }) {
    await this.withLock(roomId, async () => {
      const s = await this.getOrCreate(roomId);
      if (s.videoSessionHash) return; // sealed: the record is closed
      const presence: Interval[] = s.presenceJson ? JSON.parse(s.presenceJson) : [];
      if (presence.some((i) => i.role === role && !i.leftAt)) return; // already present (reconnect race)
      presence.push({ role, joinedAt: new Date().toISOString() });
      s.presenceJson = JSON.stringify(presence);
      if (role === 'notary') {
        s.notaryId = who.notaryId ?? s.notaryId;
        s.notaryDid = who.notaryDid ?? s.notaryDid;
      } else if (who.address) {
        s.citizenAddress = who.address;
      }
      await this.sessionRepo.save(s);
    });
  }

  /** True once both roles have connected to this room at least once (not necessarily at the same time). */
  async bothHaveJoined(roomId: string): Promise<boolean> {
    const s = await this.sessionRepo.findOne({ where: { roomId } });
    if (!s?.presenceJson) return false;
    const presence: Interval[] = JSON.parse(s.presenceJson);
    return presence.some((i) => i.role === 'citizen') && presence.some((i) => i.role === 'notary');
  }

  async recordLeave(roomId: string, role: Role) {
    await this.withLock(roomId, async () => {
      const s = await this.sessionRepo.findOne({ where: { roomId } });
      if (!s || !s.presenceJson || s.videoSessionHash) return;
      const presence: Interval[] = JSON.parse(s.presenceJson);
      const open = presence.find((i) => i.role === role && !i.leftAt);
      if (!open) return;
      open.leftAt = new Date().toISOString();
      s.presenceJson = JSON.stringify(presence);
      await this.sessionRepo.save(s);
    });
  }

  /** Total time (and first start / last end) during which BOTH roles were connected. */
  static overlap(presence: Interval[], now = Date.now()) {
    const span = (role: Role) =>
      presence.filter((i) => i.role === role).map((i) => [Date.parse(i.joinedAt), i.leftAt ? Date.parse(i.leftAt) : now] as [number, number]);
    const citizen = span('citizen');
    const notary = span('notary');
    let total = 0;
    let first = Infinity;
    let last = -Infinity;
    for (const [cs, ce] of citizen) {
      for (const [ns, ne] of notary) {
        const s = Math.max(cs, ns);
        const e = Math.min(ce, ne);
        if (e > s) {
          total += e - s;
          first = Math.min(first, s);
          last = Math.max(last, e);
        }
      }
    }
    return { seconds: Math.floor(total / 1000), start: first, end: last };
  }

  // ---- recording ledger -----------------------------------------------------------------------

  /** Store a recording chunk uploaded by an authenticated participant and extend that role's hash chain. */
  async addChunk(roomId: string, role: Role, index: number, data: Uint8Array): Promise<Ledger> {
    if (!Number.isInteger(index) || index < 0) throw new BadRequestException('Invalid chunk index');
    if (!data || data.byteLength === 0) throw new BadRequestException('Empty chunk');
    if (data.byteLength > this.maxChunk) throw new BadRequestException('Chunk too large');

    return this.withLock(roomId, async () => {
      const s = await this.sessionRepo.findOne({ where: { roomId } });
      if (!s || !s.isActive || s.videoSessionHash) throw new BadRequestException('Session is not recording');
      const ledgers: Ledgers = s.ledgerJson ? JSON.parse(s.ledgerJson) : {};
      const l: Ledger = ledgers[role] ?? { count: 0, bytes: 0, head: GENESIS };
      if (index !== l.count) throw new BadRequestException(`Out-of-order chunk: expected ${l.count}, got ${index}`);

      const { head } = chainStep(l.head, data, index);
      const dir = path.join(this.recordingsDir, roomId.replace(/[^a-zA-Z0-9_-]/g, '_'));
      fs.mkdirSync(dir, { recursive: true });
      // The hash chain covers the plaintext chunk; what is written to disk is encrypted (context binds it to its slot)
      fs.writeFileSync(this.chunkFile(dir, role, index), this.storage.encrypt(data, this.chunkContext(roomId, role, index)));

      ledgers[role] = { count: l.count + 1, bytes: l.bytes + data.byteLength, head };
      s.ledgerJson = JSON.stringify(ledgers);
      await this.sessionRepo.save(s);
      return ledgers[role]!;
    });
  }

  /** Re-read the stored recordings from disk and check them against the ledger (detects later tampering). */
  async verifyRecordings(roomId: string): Promise<{ ok: boolean; problems: string[] }> {
    const s = await this.sessionRepo.findOne({ where: { roomId } });
    if (!s?.ledgerJson) return { ok: false, problems: ['No recordings'] };
    const ledgers: Ledgers = JSON.parse(s.ledgerJson);
    const dir = path.join(this.recordingsDir, roomId.replace(/[^a-zA-Z0-9_-]/g, '_'));
    const problems: string[] = [];
    for (const role of Object.keys(ledgers) as Role[]) {
      let head = GENESIS;
      for (let i = 0; i < ledgers[role]!.count; i++) {
        const file = this.chunkFile(dir, role, i);
        if (!fs.existsSync(file)) { problems.push(`${role}: chunk ${i} is missing`); break; }
        let plain: Uint8Array;
        try {
          plain = this.storage.decrypt(fs.readFileSync(file), this.chunkContext(roomId, role, i));
        } catch {
          problems.push(`${role}: chunk ${i} cannot be decrypted (corrupt or tampered)`);
          break;
        }
        head = chainStep(head, plain, i).head;
      }
      if (head !== ledgers[role]!.head) problems.push(`${role}: recording does not match its hash chain`);
    }
    return { ok: problems.length === 0, problems };
  }

  // ---- sealing --------------------------------------------------------------------------------

  /**
   * Seal the session for a request. Fails unless a real session took place:
   * both parties connected together for long enough, and both recordings were received.
   */
  async seal(
    roomId: string,
    ctx: { requestId: string; docHash: string; citizenDid: string; notaryId: string },
  ): Promise<SealResult> {
    return this.withLock(roomId, async () => {
      const s = await this.sessionRepo.findOne({ where: { roomId } });
      if (!s) throw new BadRequestException('No video session took place in this room');
      if (s.videoSessionHash && s.sealedRecordJson) return this.resultFrom(s);
      if (s.notaryId !== ctx.notaryId) throw new BadRequestException('You did not conduct this video session');

      const presence: Interval[] = s.presenceJson ? JSON.parse(s.presenceJson) : [];
      const o = SessionService.overlap(presence);
      if (o.seconds < this.minSeconds) {
        throw new BadRequestException(
          `The citizen and the notary were together for only ${o.seconds}s; at least ${this.minSeconds}s is required`,
        );
      }
      const ledgers: Ledgers = s.ledgerJson ? JSON.parse(s.ledgerJson) : {};
      if (!ledgers.citizen?.count) throw new BadRequestException("No recording was received from the citizen's device");
      if (!ledgers.notary?.count) throw new BadRequestException("No recording was received from the notary's device");

      const record: SealedRecord = {
        v: 1,
        roomId,
        requestId: ctx.requestId,
        docHash: ctx.docHash,
        citizenDid: ctx.citizenDid,
        notary: { id: s.notaryId, did: s.notaryDid },
        startedAt: new Date(o.start).toISOString(),
        endedAt: new Date(o.end).toISOString(),
        overlapSeconds: o.seconds,
        recordings: ledgers,
      };
      const videoSessionHash = '0x' + bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(sortKeys(record)))));

      s.sealedRecordJson = JSON.stringify(record);
      s.videoSessionHash = videoSessionHash;
      s.requestId = ctx.requestId;
      s.isActive = false;
      s.endedAt = new Date(o.end);
      await this.sessionRepo.save(s);
      this.logger.log(`Sealed session ${roomId}: ${o.seconds}s, hash ${videoSessionHash.slice(0, 14)}…`);
      return this.resultFrom(s);
    });
  }

  private resultFrom(s: SessionEntity): SealResult {
    const record: SealedRecord = JSON.parse(s.sealedRecordJson);
    return {
      videoSessionHash: s.videoSessionHash,
      record,
      startedAtUnix: Math.floor(Date.parse(record.startedAt) / 1000),
      endedAtUnix: Math.floor(Date.parse(record.endedAt) / 1000),
    };
  }

  async getSession(roomId: string): Promise<SessionEntity | null> {
    return this.sessionRepo.findOne({ where: { roomId } });
  }

  /** Public, non-sensitive summary of a sealed session. */
  async getEvidence(roomId: string) {
    const s = await this.sessionRepo.findOne({ where: { roomId } });
    if (!s?.sealedRecordJson) return null;
    const r: SealedRecord = JSON.parse(s.sealedRecordJson);
    return {
      videoSessionHash: s.videoSessionHash,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      overlapSeconds: r.overlapSeconds,
      recordedChunks: { citizen: r.recordings.citizen?.count ?? 0, notary: r.recordings.notary?.count ?? 0 },
    };
  }
}
