import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';
// snarkjs ships no types
// eslint-disable-next-line @typescript-eslint/no-var-requires
const snarkjs = require('snarkjs');

export interface AgeProof {
  proof: any;
  /** [issuerAx, issuerAy, currentYear, minAge, commitment, holderAddress, didHash] */
  publicSignals: string[];
}

export interface SolidityProof {
  pA: [bigint, bigint];
  pB: [[bigint, bigint], [bigint, bigint]];
  pC: [bigint, bigint];
  pubSignals: bigint[];
}

export const MIN_AGE = 18;

/** sha256(did) >> 8: the field-element form of a DID used in the circuit and the contract. */
export const didToField = (did: string) =>
  (BigInt('0x' + createHash('sha256').update(did, 'utf8').digest('hex')) >> BigInt(8)).toString();

/**
 * Verifies the citizen's zero-knowledge age proof (Groth16, AgeAndIdentityProof circuit).
 * Same checks as the on-chain verifier, so bad requests are rejected before spending gas.
 */
@Injectable()
export class ZkpService {
  private readonly logger = new Logger(ZkpService.name);
  private vkey?: any;
  private issuerKey?: { x: string; y: string };

  constructor(private readonly config: ConfigService) {}

  private loadVerificationKey() {
    if (this.vkey) return this.vkey;
    const file =
      process.env.ZKP_VKEY_PATH ||
      path.join(__dirname, '../../../../zkp-circuits/artifacts/verification_key.json');
    if (!fs.existsSync(file)) {
      throw new Error(`ZKP verification key not found at ${file}. Run: npm run zkp:compile`);
    }
    this.vkey = JSON.parse(fs.readFileSync(file, 'utf8'));
    return this.vkey;
  }

  /** The issuer's BabyJubJub key, fetched from the issuer service (trusted configuration, never from the proof). */
  private async getIssuerKey(forceRefresh = false) {
    if (this.issuerKey && !forceRefresh) return this.issuerKey;
    const url = this.config.get('mockBneidUrl') || this.config.get('mockVneidUrl');
    const { data } = await axios.get(`${url}/api/bneid/credentials/issuer-info`);
    if (!data.zkPublicKey?.x) throw new Error('Issuer did not publish a ZK public key');
    this.issuerKey = { x: String(data.zkPublicKey.x), y: String(data.zkPublicKey.y) };
    return this.issuerKey;
  }

  private checkSignals(signals: string[], holderAddress: string, did: string, issuer: { x: string; y: string }): string | null {
    if (!Array.isArray(signals) || signals.length !== 7) return 'Unexpected number of public signals';
    if (signals[0] !== issuer.x || signals[1] !== issuer.y) return 'Untrusted issuer';
    if (signals[2] !== String(new Date().getUTCFullYear())) return 'Proof is for the wrong year';
    if (signals[3] !== String(MIN_AGE)) return 'Wrong minimum age';
    if (BigInt(signals[5]) !== BigInt(holderAddress)) return 'Proof is bound to a different wallet';
    if (signals[6] !== didToField(did)) return 'Proof was issued to a different identity than the credential';
    return null;
  }

  async verifyAgeProof(zkp: AgeProof, holderAddress: string, did: string): Promise<{ valid: boolean; error?: string }> {
    try {
      if (!zkp?.proof || !Array.isArray(zkp.publicSignals)) return { valid: false, error: 'Missing proof' };
      const signals = zkp.publicSignals.map(String);

      let error = this.checkSignals(signals, holderAddress, did, await this.getIssuerKey());
      if (error === 'Untrusted issuer') error = this.checkSignals(signals, holderAddress, did, await this.getIssuerKey(true));
      if (error) return { valid: false, error };

      const ok = await snarkjs.groth16.verify(this.loadVerificationKey(), signals, zkp.proof);
      return ok ? { valid: true } : { valid: false, error: 'Invalid proof' };
    } catch (e: any) {
      this.logger.error(`Age proof verification failed: ${e.message}`);
      return { valid: false, error: 'Proof verification failed' };
    }
  }

  /** Format a verified proof as arguments for NotarizationWorkflow.initiateRequest. */
  async toSolidity(zkp: AgeProof): Promise<SolidityProof> {
    const raw = await snarkjs.groth16.exportSolidityCallData(zkp.proof, zkp.publicSignals.map(String));
    const [pA, pB, pC, pub] = JSON.parse(`[${raw}]`);
    const big = (v: string) => BigInt(v);
    return {
      pA: [big(pA[0]), big(pA[1])],
      pB: [[big(pB[0][0]), big(pB[0][1])], [big(pB[1][0]), big(pB[1][1])]],
      pC: [big(pC[0]), big(pC[1])],
      pubSignals: pub.map(big),
    };
  }
}
