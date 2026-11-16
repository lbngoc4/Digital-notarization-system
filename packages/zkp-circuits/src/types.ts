export interface ZKProof {
  pi_a: [string, string, string];
  pi_b: [[string, string], [string, string], [string, string]];
  pi_c: [string, string, string];
  protocol: 'groth16';
  curve: 'bn128';
}

/** Order of the circuit's public signals (and of the Solidity verifier's `uint[7]`). */
export const PUBLIC_SIGNALS = ['issuerAx', 'issuerAy', 'currentYear', 'minAge', 'commitment', 'holderAddress', 'didHash'] as const;
export type PublicSignals = [string, string, string, string, string, string, string];

/** ZK-friendly attestation signed by the BNeID issuer (EdDSA-Poseidon over BabyJubJub). */
export interface ZkAttestation {
  birthYear: string;
  citizenId: string;
  /** sha256(holder DID) >> 8: the DID this attestation was issued to */
  didHash: string;
  signature: { R8x: string; R8y: string; S: string };
  issuerPublicKey: { x: string; y: string };
}

export interface ZKProofPackage {
  proof: ZKProof;
  /** [issuerAx, issuerAy, currentYear, minAge, commitment, holderAddress, didHash] as decimal strings */
  publicSignals: PublicSignals;
  /** Poseidon(citizenId, secret): pseudonymous identity commitment (also publicSignals[4]) */
  commitment: string;
  /** Arguments for NotarizationWorkflow.initiateRequest, as 0x-hex strings */
  solidityCalldata: {
    pA: [string, string];
    pB: [[string, string], [string, string]];
    pC: [string, string];
    pubSignals: PublicSignals;
  };
}

export interface ProverInput {
  attestation: ZkAttestation;
  /** Holder's random secret (decimal or 0x-hex, < BN254 field). Never leaves the holder. */
  secret: string;
  currentYear: number;
  /** Wallet address the proof is bound to */
  holderAddress: string;
  minAge?: number;
}
