import * as snarkjs from 'snarkjs';
import { buildPoseidon } from 'circomlibjs';
import { assertArtifacts, WASM_PATH, ZKEY_PATH } from './artifacts';
import { ProverInput, PublicSignals, ZKProof, ZKProofPackage } from './types';

export class ZKProver {
  private poseidon: any;

  async init(): Promise<void> {
    this.poseidon = await buildPoseidon();
  }

  /** Poseidon(citizenId, secret): the pseudonymous identity commitment. */
  commitment(citizenId: string, secret: string): string {
    return this.poseidon.F.toString(this.poseidon([BigInt(citizenId), BigInt(secret)]));
  }

  /**
   * Generate a real Groth16 proof. There is no mock fallback: if the artifacts are missing or the
   * witness does not satisfy the circuit (under-age, forged attestation, ...), this throws.
   */
  async generateProof(input: ProverInput): Promise<ZKProofPackage> {
    if (!this.poseidon) await this.init();
    assertArtifacts();

    const { attestation: a } = input;
    const minAge = input.minAge ?? 18;
    const commitment = this.commitment(a.citizenId, input.secret);

    const circuitInputs = {
      issuerAx: a.issuerPublicKey.x,
      issuerAy: a.issuerPublicKey.y,
      currentYear: String(input.currentYear),
      minAge: String(minAge),
      commitment,
      holderAddress: BigInt(input.holderAddress).toString(),
      didHash: a.didHash,
      birthYear: a.birthYear,
      citizenId: a.citizenId,
      secret: BigInt(input.secret).toString(),
      sigS: a.signature.S,
      sigR8x: a.signature.R8x,
      sigR8y: a.signature.R8y,
    };

    const { proof, publicSignals } = await snarkjs.groth16.fullProve(circuitInputs, WASM_PATH, ZKEY_PATH);
    const calldata = await snarkjs.groth16.exportSolidityCallData(proof, publicSignals);
    const [pA, pB, pC, pubSignals] = JSON.parse(`[${calldata}]`);

    return {
      proof: proof as ZKProof,
      publicSignals: publicSignals as PublicSignals,
      commitment,
      solidityCalldata: { pA, pB, pC, pubSignals },
    };
  }
}

export { ZKProver as default };
