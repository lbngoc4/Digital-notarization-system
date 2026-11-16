import { randomBytes } from 'crypto';
import type { ZkAttestation } from '../src/types';
import { didToField } from '../src/did';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { buildEddsa, buildPoseidon } = require('circomlibjs');

/** Test double of the BNeID issuer's ZK signer (same scheme as packages/mock-vneid-issuer). */
export class IssuerSim {
  private constructor(private eddsa: any, private poseidon: any, private key: Buffer, readonly publicKey: { x: string; y: string }) {}

  static async create(): Promise<IssuerSim> {
    const eddsa = await buildEddsa();
    const poseidon = await buildPoseidon();
    const key = randomBytes(32);
    const pub = eddsa.prv2pub(key);
    return new IssuerSim(eddsa, poseidon, key, {
      x: eddsa.F.toObject(pub[0]).toString(),
      y: eddsa.F.toObject(pub[1]).toString(),
    });
  }

  attest(birthYear: number, citizenId: string, did = 'did:key:zTestHolder'): ZkAttestation {
    const F = this.eddsa.F;
    const didHash = didToField(did);
    const sig = this.eddsa.signPoseidon(this.key, this.poseidon([BigInt(birthYear), BigInt(citizenId), BigInt(didHash)]));
    return {
      birthYear: String(birthYear),
      citizenId,
      didHash,
      signature: { R8x: F.toObject(sig.R8[0]).toString(), R8y: F.toObject(sig.R8[1]).toString(), S: sig.S.toString() },
      issuerPublicKey: this.publicKey,
    };
  }
}

export const randomSecret = () => BigInt('0x' + randomBytes(31).toString('hex')).toString();
