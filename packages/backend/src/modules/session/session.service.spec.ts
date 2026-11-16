import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { SessionService, chainStep } from './session.service';
import { StorageService } from '../storage/storage.service';

class FakeRepo {
  rows: any[] = [];
  create = (o: any) => ({ ...o });
  async findOne({ where }: any) { return this.rows.find((r) => Object.entries(where).every(([k, v]) => r[k] === v)); }
  async save(o: any) { if (!this.rows.includes(o)) this.rows.push(o); return o; }
}

const chunk = (n: number) => new Uint8Array(Array.from({ length: 64 }, (_, i) => (i + n) % 251));
const ago = (s: number) => new Date(Date.now() - s * 1000).toISOString();

describe('video session evidence', () => {
  let svc: SessionService;
  let repo: FakeRepo;
  let dir: string;
  const cfg = (minSessionSeconds = 10) => ({
    get: (k: string) => ({ 'video.recordingsDir': dir, 'video.minSessionSeconds': minSessionSeconds, 'video.maxChunkBytes': 1024 })[k],
  });
  const ctx = { requestId: 'r1', docHash: '0x' + 'ab'.repeat(32), citizenDid: 'did:key:zC', notaryId: 'notary-1' };

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rec-'));
    repo = new FakeRepo();
    svc = new SessionService(repo as any, cfg() as any, new StorageService({ get: (k: string) => ({ 'storage.dir': dir })[k] } as any));
  });

  /** Put two parties in the room for `seconds` and have both upload a recording. */
  async function realSession(room: string, seconds: number, opts: { citizenChunks?: number; notaryChunks?: number } = {}) {
    await svc.recordJoin(room, 'notary', { notaryId: 'notary-1', notaryDid: 'did:notary:vnpt_ca_01' });
    await svc.recordJoin(room, 'citizen', { address: '0xabc' });
    const s = repo.rows.find((r) => r.roomId === room);
    // rewrite the presence to simulate time passing (server clock based)
    const presence = JSON.parse(s.presenceJson);
    presence.forEach((i: any) => (i.joinedAt = ago(seconds)));
    s.presenceJson = JSON.stringify(presence);
    for (let i = 0; i < (opts.citizenChunks ?? 2); i++) await svc.addChunk(room, 'citizen', i, chunk(i));
    for (let i = 0; i < (opts.notaryChunks ?? 2); i++) await svc.addChunk(room, 'notary', i, chunk(i + 100));
  }

  it('hash chain changes if a chunk is edited, dropped or reordered', () => {
    const G = '00'.repeat(32);
    const a1 = chainStep(G, chunk(1), 0).head;
    const a2 = chainStep(a1, chunk(2), 1).head;
    expect(chainStep(G, chunk(9), 0).head).not.toBe(a1); // edited
    const swapped = chainStep(chainStep(G, chunk(2), 0).head, chunk(1), 1).head;
    expect(swapped).not.toBe(a2); // reordered
    expect(chainStep(G, chunk(1), 0).head).toBe(a1); // deterministic
  });

  it('computes the time both parties were connected together', () => {
    const t = (s: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, s)).toISOString();
    const o = SessionService.overlap(
      [
        { role: 'notary', joinedAt: t(0), leftAt: t(100) },
        { role: 'citizen', joinedAt: t(30), leftAt: t(70) },
      ],
      Date.UTC(2026, 0, 1, 0, 5, 0),
    );
    expect(o.seconds).toBe(40);
    expect(SessionService.overlap([{ role: 'notary', joinedAt: t(0), leftAt: t(10) }, { role: 'citizen', joinedAt: t(20), leftAt: t(30) }]).seconds).toBe(0);
  });

  it('seals a genuine session and binds the hash to the document and the request', async () => {
    await realSession('room1', 30);
    const r = await svc.seal('room1', ctx);
    expect(r.videoSessionHash).toMatch(/^0x[0-9a-f]{64}$/);
    expect(r.record.overlapSeconds).toBeGreaterThanOrEqual(29);
    expect(r.startedAtUnix).toBeLessThan(r.endedAtUnix);
    expect(r.record.recordings.citizen!.count).toBe(2);
    expect(r.record.docHash).toBe(ctx.docHash);
    // sealing again is idempotent
    expect((await svc.seal('room1', ctx)).videoSessionHash).toBe(r.videoSessionHash);

    await realSession('room2', 30);
    const other = await svc.seal('room2', { ...ctx, docHash: '0x' + '11'.repeat(32) });
    expect(other.videoSessionHash).not.toBe(r.videoSessionHash);
  });

  it('refuses to seal when there was no real session', async () => {
    await expect(svc.seal('nobody-came', ctx)).rejects.toThrow('No video session took place');

    await realSession('short', 3);
    await expect(svc.seal('short', ctx)).rejects.toThrow(/only 3s|only [0-9]+s/);

    await realSession('no-citizen-video', 30, { citizenChunks: 0 });
    await expect(svc.seal('no-citizen-video', ctx)).rejects.toThrow("citizen's device");

    await realSession('no-notary-video', 30, { notaryChunks: 0 });
    await expect(svc.seal('no-notary-video', ctx)).rejects.toThrow("notary's device");
  });

  it('a notary cannot seal a session someone else conducted', async () => {
    await realSession('r', 30);
    await expect(svc.seal('r', { ...ctx, notaryId: 'notary-2' })).rejects.toThrow('did not conduct');
  });

  it('rejects out-of-order, empty and oversized chunks, and chunks after sealing', async () => {
    await realSession('c', 30, { citizenChunks: 1, notaryChunks: 1 });
    await expect(svc.addChunk('c', 'citizen', 5, chunk(1))).rejects.toThrow('Out-of-order');
    await expect(svc.addChunk('c', 'citizen', 1, new Uint8Array(0))).rejects.toThrow('Empty');
    await expect(svc.addChunk('c', 'citizen', 1, new Uint8Array(2048))).rejects.toThrow('too large');
    await svc.seal('c', ctx);
    await expect(svc.addChunk('c', 'citizen', 1, chunk(1))).rejects.toThrow('not recording');
  });

  it('stores recordings encrypted: the bytes on disk are not the recording', async () => {
    await realSession('e', 30, { citizenChunks: 1, notaryChunks: 1 });
    const onDisk = fs.readFileSync(path.join(dir, 'e', 'citizen-000000.webm.enc'));
    expect(Buffer.from(chunk(0)).equals(onDisk)).toBe(false);
    expect(onDisk.includes(Buffer.from(chunk(0)))).toBe(false);
    expect((await svc.verifyRecordings('e')).ok).toBe(true); // still verifiable after decrypting
  });

  it('a recording chunk copied into another slot is rejected', async () => {
    await realSession('m', 30);
    fs.copyFileSync(path.join(dir, 'm', 'citizen-000000.webm.enc'), path.join(dir, 'm', 'citizen-000001.webm.enc'));
    expect((await svc.verifyRecordings('m')).problems.join()).toMatch(/cannot be decrypted/);
  });

  it('detects later tampering with a stored recording', async () => {
    await realSession('t', 30);
    await svc.seal('t', ctx);
    expect((await svc.verifyRecordings('t')).ok).toBe(true);

    const file = path.join(dir, 't', 'citizen-000001.webm.enc');
    fs.writeFileSync(file, chunk(77));
    const r = await svc.verifyRecordings('t');
    expect(r.ok).toBe(false);
    expect(r.problems.join()).toMatch(/citizen/);

    fs.rmSync(path.join(dir, 't', 'notary-000000.webm.enc'));
    expect((await svc.verifyRecordings('t')).problems.join()).toMatch(/notary: chunk 0 is missing/);
  });
});
