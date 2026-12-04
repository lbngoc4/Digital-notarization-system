import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { rawCidV1 } from './cid';
import { decryptEnvelope, encryptEnvelope, parseMasterKey } from './envelope';
import { StorageService } from './storage.service';

const KEY = parseMasterKey('11'.repeat(32));
const doc = Buffer.from('Giay uy quyen: toi uy quyen cho ... (noi dung nhay cam)');

describe('envelope encryption', () => {
  it('round-trips and does not leak the plaintext', () => {
    const blob = encryptEnvelope(KEY, doc, 'doc:1');
    expect(blob.includes(doc.subarray(0, 12))).toBe(false);
    expect(decryptEnvelope(KEY, blob, 'doc:1').equals(doc)).toBe(true);
  });

  it('uses a fresh data key and IV each time', () => {
    expect(encryptEnvelope(KEY, doc, 'doc:1').equals(encryptEnvelope(KEY, doc, 'doc:1'))).toBe(false);
  });

  it('fails for the wrong key, the wrong context, or any modified byte', () => {
    const blob = encryptEnvelope(KEY, doc, 'doc:1');
    expect(() => decryptEnvelope(parseMasterKey('22'.repeat(32)), blob, 'doc:1')).toThrow(/Decryption failed/);
    expect(() => decryptEnvelope(KEY, blob, 'doc:2')).toThrow(/Decryption failed/);
    for (const i of [0, 10, 40, 60, 100, blob.length - 1]) {
      const bad = Buffer.from(blob);
      bad[i] ^= 1;
      expect(() => decryptEnvelope(KEY, bad, 'doc:1')).toThrow();
    }
    expect(() => decryptEnvelope(KEY, Buffer.from('nope'), 'doc:1')).toThrow(/Not an encrypted object/);
  });

  it('rejects malformed master keys', () => {
    expect(() => parseMasterKey('abcd')).toThrow(/64 hex/);
  });
});

describe('content identifiers', () => {
  it('matches the known CIDv1 (raw, sha2-256) of the empty input', () => {
    expect(rawCidV1(new Uint8Array(0))).toBe('bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku');
  });
  it('changes with any byte', () => {
    expect(rawCidV1(Buffer.from('a'))).not.toBe(rawCidV1(Buffer.from('b')));
  });
});

describe('StorageService', () => {
  let dir: string;
  const make = (extra: Record<string, unknown> = {}) =>
    new StorageService({ get: (k: string) => ({ 'storage.dir': dir, ...extra })[k] } as any);
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'store-'));
  });

  it('stores encrypted bytes under the CID of the ciphertext and reads them back', async () => {
    const svc = make();
    const { cid, size, backend } = await svc.put(doc, 'doc:r1');
    expect(backend).toBe('local');
    expect(cid.startsWith('bafkrei')).toBe(true);
    const onDisk = fs.readFileSync(path.join(dir, 'objects', cid));
    expect(onDisk.length).toBe(size);
    expect(rawCidV1(onDisk)).toBe(cid); // the CID really is the hash of what is stored
    expect(onDisk.includes(doc.subarray(0, 12))).toBe(false);
    expect((await svc.get(cid, 'doc:r1')).equals(doc)).toBe(true);
  });

  it('refuses an object that was modified, or read in the wrong context', async () => {
    const svc = make();
    const { cid } = await svc.put(doc, 'doc:r1');
    await expect(svc.get(cid, 'doc:other')).rejects.toThrow(/Decryption failed/);
    const file = path.join(dir, 'objects', cid);
    const bytes = fs.readFileSync(file);
    bytes[bytes.length - 1] ^= 1;
    fs.writeFileSync(file, bytes);
    await expect(svc.get(cid, 'doc:r1')).rejects.toThrow(/does not match its CID/);
  });

  it('does not accept path-like identifiers', async () => {
    await expect(make().get('../../etc/passwd', 'x')).rejects.toThrow(/Invalid content identifier/);
  });

  it('keeps the same development key across restarts, and uses the configured key when given', async () => {
    const { cid } = await make().put(doc, 'doc:r1');
    expect((await make().get(cid, 'doc:r1')).equals(doc)).toBe(true); // new instance, same generated key
    const withKey = make({ 'storage.masterKey': '33'.repeat(32) });
    await expect(withKey.get(cid, 'doc:r1')).rejects.toThrow(/Decryption failed/);
  });

  it('fails closed in production when no key is configured', async () => {
    await expect(make({ 'storage.requireMasterKey': true }).put(doc, 'doc:r1')).rejects.toThrow(/STORAGE_MASTER_KEY/);
  });

  it('pins to IPFS when an API URL is configured and uses the CID the node returns', async () => {
    const real = (global as any).fetch;
    const calls: string[] = [];
    (global as any).fetch = jest.fn(async (url: string) => {
      calls.push(url);
      return { ok: true, json: async () => ({ Hash: 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi' }) };
    });
    try {
      const out = await make({ 'storage.ipfsApiUrl': 'http://ipfs.local:5001/' }).put(doc, 'doc:r1');
      expect(out).toMatchObject({ backend: 'ipfs', cid: 'bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi' });
      expect(calls[0]).toBe('http://ipfs.local:5001/api/v0/add?cid-version=1&pin=true');
    } finally {
      (global as any).fetch = real;
    }
  });
});
