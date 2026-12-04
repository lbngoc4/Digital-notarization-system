import { createHash } from 'crypto';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';

const base32 = (bytes: Uint8Array): string => {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
};

/**
 * CIDv1, raw codec (0x55), sha2-256 multihash, base32 ("bafkrei…"). This is the same identifier IPFS gives a
 * single raw block, so anyone can recompute it from the stored bytes and check that the content was not changed.
 */
export function rawCidV1(data: Uint8Array): string {
  const digest = createHash('sha256').update(data).digest();
  return 'b' + base32(Buffer.concat([Buffer.from([0x01, 0x55, 0x12, 0x20]), digest]));
}
