import * as snarkjs from 'snarkjs';
import fs from 'fs';
import { VKEY_PATH } from './artifacts';
import { PublicSignals, ZKProof } from './types';
import { didToField } from './did';

export class ZKVerifier {
  private verificationKey: any;

  async init(): Promise<void> {
    this.verificationKey = JSON.parse(fs.readFileSync(VKEY_PATH, 'utf8'));
  }

  /** Cryptographic check of the Groth16 proof only. Callers must also check the public signals (see checkSignals). */
  async verifyProof(proof: ZKProof, publicSignals: string[]): Promise<boolean> {
    if (!this.verificationKey) await this.init();
    try {
      return await snarkjs.groth16.verify(this.verificationKey, publicSignals, proof);
    } catch {
      return false;
    }
  }

  /**
   * Semantic checks the Solidity contract also performs, so the backend can reject early:
   * trusted issuer key, current year, minimum age, the wallet and the holder DID the proof is bound to.
   */
  checkSignals(
    signals: PublicSignals,
    expected: { issuerKey: { x: string; y: string }; currentYear: number; minAge?: number; holderAddress: string; did: string },
  ): string | null {
    if (signals.length !== 7) return 'Unexpected number of public signals';
    if (signals[0] !== expected.issuerKey.x || signals[1] !== expected.issuerKey.y) return 'Untrusted issuer';
    if (signals[2] !== String(expected.currentYear)) return 'Wrong year';
    if (signals[3] !== String(expected.minAge ?? 18)) return 'Wrong minimum age';
    if (BigInt(signals[5]) !== BigInt(expected.holderAddress)) return 'Proof bound to another address';
    if (signals[6] !== didToField(expected.did)) return 'Proof bound to another identity (DID)';
    return null;
  }
}
