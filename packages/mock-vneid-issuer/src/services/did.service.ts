import * as ed from '@noble/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import * as fs from 'fs';
import * as path from 'path';

export interface IssuerKeyPair {
  privateKey: Uint8Array;
  publicKey: Uint8Array;
  did: string;
  verificationMethod: string;
}

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function encodeBase58(buffer: Uint8Array): string {
  let digits: number[] = [0];
  for (let i = 0; i < buffer.length; ++i) {
    for (let j = 0; j < digits.length; ++j) digits[j] <<= 8;
    digits[0] += buffer[i];
    let carry = 0;
    for (let j = 0; j < digits.length; ++j) {
      digits[j] += carry;
      carry = (digits[j] / 58) | 0;
      digits[j] %= 58;
    }
    while (carry) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  for (let i = 0; buffer[i] === 0 && i < buffer.length - 1; ++i) digits.push(0);
  return digits.reverse().map(digit => ALPHABET[digit]).join('');
}

export class DIDService {
  /**
   * Load the issuer keypair from disk, or create and persist one on first run.
   * Keeps the issuer DID stable across restarts so previously issued VCs stay valid.
   */
  static async loadOrCreateIssuerKeypair(file = path.join(process.cwd(), '.issuer-key.json')): Promise<IssuerKeyPair> {
    let privateKey: Uint8Array;
    try {
      privateKey = Uint8Array.from(Buffer.from(JSON.parse(fs.readFileSync(file, 'utf8')).privateKey, 'hex'));
      if (privateKey.length !== 32) throw new Error('bad key length');
    } catch {
      privateKey = ed.utils.randomPrivateKey();
      fs.writeFileSync(file, JSON.stringify({ privateKey: Buffer.from(privateKey).toString('hex') }), { mode: 0o600 });
    }
    return DIDService.keypairFromPrivateKey(privateKey);
  }

  static async generateIssuerKeypair(): Promise<IssuerKeyPair> {
    return DIDService.keypairFromPrivateKey(ed.utils.randomPrivateKey());
  }

  private static async keypairFromPrivateKey(privateKey: Uint8Array): Promise<IssuerKeyPair> {
    const publicKey = await ed.getPublicKeyAsync(privateKey);
    
    // Prefix with ed25519 multicodec (0xed01)
    const prefixedKey = new Uint8Array(2 + publicKey.length);
    prefixedKey[0] = 0xed;
    prefixedKey[1] = 0x01;
    prefixedKey.set(publicKey, 2);
    
    const did = `did:key:z${encodeBase58(prefixedKey)}`;
    const verificationMethod = `${did}#key-1`;
    
    return { privateKey, publicKey, did, verificationMethod };
  }

  static citizenIdToDid(citizenId: string): string {
    const hash = sha256(new TextEncoder().encode(citizenId));
    const publicKey = hash.slice(0, 32);
    
    const prefixedKey = new Uint8Array(2 + publicKey.length);
    prefixedKey[0] = 0xed;
    prefixedKey[1] = 0x01;
    prefixedKey.set(publicKey, 2);
    
    return `did:key:z${encodeBase58(prefixedKey)}`;
  }
}
