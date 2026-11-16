import * as fs from 'fs';
import * as path from 'path';
import { createHash, randomBytes } from 'crypto';
// circomlibjs ships no types
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { buildEddsa, buildPoseidon } = require('circomlibjs');

export interface ZkIssuerPublicKey {
  /** BabyJubJub public key, decimal strings (field elements) */
  x: string;
  y: string;
}

export interface ZkAttestation {
  /** Attested values, as decimal field elements. Private to the holder: they are the circuit's secret inputs. */
  birthYear: string;
  citizenId: string;
  /** sha256(holder DID) >> 8: ties the attestation to the DID of the credential it accompanies */
  didHash: string;
  /** EdDSA-Poseidon signature over Poseidon(birthYear, citizenId, didHash) */
  signature: { R8x: string; R8y: string; S: string };
  issuerPublicKey: ZkIssuerPublicKey;
}

/**
 * ZK-friendly attestation. The Ed25519 W3C VC is not usable inside a SNARK (too many constraints),
 * so the issuer additionally signs (birthYear, citizenId, didHash) with EdDSA over BabyJubJub using Poseidon.
 * The age circuit verifies this signature, which is what ties the proof to the issuer.
 */
/** sha256(did) >> 8, a 248-bit field element. Same function in the circuit tests, the contract and the browser. */
export function didToField(did: string): string {
  return (BigInt('0x' + createHash('sha256').update(did, 'utf8').digest('hex')) >> BigInt(8)).toString();
}

export class ZkAttestationService {
  private constructor(
    private readonly eddsa: any,
    private readonly poseidon: any,
    private readonly privateKey: Buffer,
    readonly publicKey: ZkIssuerPublicKey,
  ) {}

  /** Load the BabyJubJub key from the issuer key file (same file as the Ed25519 key), creating it on first run. */
  static async loadOrCreate(file = path.join(process.cwd(), '.issuer-key.json')): Promise<ZkAttestationService> {
    const eddsa = await buildEddsa();
    const poseidon = await buildPoseidon();

    let stored: any = {};
    try {
      stored = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      /* first run */
    }
    let privateKey: Buffer;
    if (typeof stored.zkPrivateKey === 'string' && stored.zkPrivateKey.length === 64) {
      privateKey = Buffer.from(stored.zkPrivateKey, 'hex');
    } else {
      privateKey = randomBytes(32);
      fs.writeFileSync(file, JSON.stringify({ ...stored, zkPrivateKey: privateKey.toString('hex') }), { mode: 0o600 });
    }

    const pub = eddsa.prv2pub(privateKey);
    const F = eddsa.F;
    return new ZkAttestationService(eddsa, poseidon, privateKey, {
      x: F.toObject(pub[0]).toString(),
      y: F.toObject(pub[1]).toString(),
    });
  }

  attest(birthYear: number, citizenId: string, holderDid: string): ZkAttestation {
    if (!/^\d{1,18}$/.test(citizenId)) throw new Error('citizenId must be numeric to be used as a field element');
    const F = this.eddsa.F;
    const didHash = didToField(holderDid);
    const message = this.poseidon([BigInt(birthYear), BigInt(citizenId), BigInt(didHash)]);
    const sig = this.eddsa.signPoseidon(this.privateKey, message);
    return {
      birthYear: String(birthYear),
      citizenId,
      didHash,
      signature: {
        R8x: F.toObject(sig.R8[0]).toString(),
        R8y: F.toObject(sig.R8[1]).toString(),
        S: sig.S.toString(),
      },
      issuerPublicKey: this.publicKey,
    };
  }
}
