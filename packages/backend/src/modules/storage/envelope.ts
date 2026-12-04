import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

/**
 * Envelope encryption at rest.
 *
 *   data key  : random 256-bit key, one per stored object
 *   object    : AES-256-GCM(data key)
 *   data key  : AES-256-GCM(master key), stored next to the object
 *
 * Both layers are authenticated with `context` as additional data (for example "doc:<requestId>"), so a stored
 * blob cannot be swapped for another one without detection. Rotating the master key only means re-wrapping the
 * small data keys, never re-encrypting the objects.
 *
 * Layout: MAGIC(4) | ivK(12) | wrappedKey(32) | tagK(16) | ivD(12) | tagD(16) | ciphertext
 */
const MAGIC = Buffer.from('BNE1');
const HEADER = MAGIC.length + 12 + 32 + 16 + 12 + 16;

export function parseMasterKey(hex: string): Buffer {
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('STORAGE_MASTER_KEY must be 64 hex characters (32 bytes)');
  return Buffer.from(hex, 'hex');
}

const seal = (key: Buffer, plaintext: Buffer, aad: Buffer) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(aad);
  const ct = Buffer.concat([c.update(plaintext), c.final()]);
  return { iv, ct, tag: c.getAuthTag() };
};

const open = (key: Buffer, iv: Buffer, ct: Buffer, tag: Buffer, aad: Buffer) => {
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAAD(aad);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(ct), d.final()]);
};

export function encryptEnvelope(masterKey: Buffer, plaintext: Uint8Array, context: string): Buffer {
  const aad = Buffer.from(context, 'utf8');
  const dataKey = randomBytes(32);
  const data = seal(dataKey, Buffer.from(plaintext), aad);
  const wrapped = seal(masterKey, dataKey, aad);
  dataKey.fill(0);
  return Buffer.concat([MAGIC, wrapped.iv, wrapped.ct, wrapped.tag, data.iv, data.tag, data.ct]);
}

export function decryptEnvelope(masterKey: Buffer, blob: Uint8Array, context: string): Buffer {
  const b = Buffer.from(blob);
  if (b.length < HEADER || !b.subarray(0, 4).equals(MAGIC)) throw new Error('Not an encrypted object');
  const aad = Buffer.from(context, 'utf8');
  let o = 4;
  const take = (n: number) => b.subarray(o, (o += n));
  const ivK = take(12);
  const wrapped = take(32);
  const tagK = take(16);
  const ivD = take(12);
  const tagD = take(16);
  const ct = b.subarray(o);
  try {
    const dataKey = open(masterKey, ivK, wrapped, tagK, aad);
    const plain = open(dataKey, ivD, ct, tagD, aad);
    dataKey.fill(0);
    return plain;
  } catch {
    // Wrong key, wrong context or modified bytes: all look the same on purpose
    throw new Error('Decryption failed: the stored object is corrupt, tampered with, or the key is wrong');
  }
}
