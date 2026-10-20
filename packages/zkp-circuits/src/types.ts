export interface ZKProof {
  pi_a: [string, string, string];
  pi_b: [[string, string], [string, string], [string, string]];
  pi_c: [string, string, string];
  protocol: 'groth16';
  curve: 'bn128';
}

export interface ZKPublicSignals {
  isAbove18: string; // '1' or '0'
  citizenIdCommitmentHash: string; // Poseidon hash as field element string
  currentYear: string;
}

export interface ZKProofPackage {
  proof: ZKProof;
  publicSignals: string[]; // [isAbove18, citizenIdCommitmentHash, currentYear]
  solidityCalldata: {
    pA: [string, string];
    pB: [[string, string], [string, string]];
    pC: [string, string];
    pubSignals: [string, string, string];
  };
}

export interface ProverInput {
  birthYear: number;
  currentYear: number;
  citizenIdSecret: string; // hex string
  rawCitizenId: string; // numeric string representation of the citizen ID
  minAge: number; // 18
}
