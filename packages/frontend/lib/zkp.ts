// Real client-side zero-knowledge proof (Groth16, snarkjs) for "the holder is at least 18",
// verified against the BNeID issuer's signed attestation. No mock fallback: if the circuit
// artifacts are missing or the witness is invalid, proving fails.

export interface ZkAttestation {
  birthYear: string;
  citizenId: string;
  /** sha256(holder DID) >> 8: the DID the issuer issued this attestation to */
  didHash: string;
  signature: { R8x: string; R8y: string; S: string };
  issuerPublicKey: { x: string; y: string };
}

export interface ZKProofResult {
  proof: any;
  /** [issuerAx, issuerAy, currentYear, minAge, commitment, holderAddress, didHash] */
  publicSignals: string[];
  /** Poseidon(citizenId, secret): pseudonymous identity commitment */
  commitment: string;
}

const WASM_URL = '/zkp/circuit.wasm';
const ZKEY_URL = '/zkp/circuit_final.zkey';
export const MIN_AGE = 18;

// BN254 scalar field order: the secret must be smaller than this
const FIELD = BigInt('21888242871839275222246405745257275088548364400416034343698204186575808495617');

/** Random 31-byte secret (always < field), kept only in this browser. */
function newSecret(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(31));
  let v = BigInt(0);
  bytes.forEach((b) => (v = (v << BigInt(8)) | BigInt(b)));
  return (v % FIELD).toString();
}

/** The holder's identity secret, created on first use and stored per DID. */
export function getOrCreateSecret(holderDid: string): string {
  const key = `zk_secret:${holderDid}`;
  try {
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created = newSecret();
    localStorage.setItem(key, created);
    return created;
  } catch {
    return newSecret(); // storage blocked: a fresh secret still produces a valid proof for this session
  }
}

export async function generateAgeProof(params: {
  attestation: ZkAttestation;
  holderDid: string;
  holderAddress: string;
  onStage?: (stage: 'loading' | 'proving') => void;
}): Promise<ZKProofResult> {
  const { attestation: a, holderDid, holderAddress, onStage } = params;
  const currentYear = new Date().getUTCFullYear();

  if (currentYear - Number(a.birthYear) < MIN_AGE) {
    throw new Error(`Does not meet the minimum age of ${MIN_AGE}`);
  }

  onStage?.('loading');
  const [snarkjs, { buildPoseidon }] = await Promise.all([import('snarkjs'), import('circomlibjs')]);
  const poseidon = await buildPoseidon();

  const secret = getOrCreateSecret(holderDid);
  const commitment = poseidon.F.toString(poseidon([BigInt(a.citizenId), BigInt(secret)]));

  onStage?.('proving');
  const { proof, publicSignals } = await snarkjs.groth16.fullProve(
    {
      issuerAx: a.issuerPublicKey.x,
      issuerAy: a.issuerPublicKey.y,
      currentYear: String(currentYear),
      minAge: String(MIN_AGE),
      commitment,
      holderAddress: BigInt(holderAddress).toString(),
      didHash: a.didHash,
      birthYear: a.birthYear,
      citizenId: a.citizenId,
      secret,
      sigS: a.signature.S,
      sigR8x: a.signature.R8x,
      sigR8y: a.signature.R8y,
    },
    WASM_URL,
    ZKEY_URL,
  );

  return { proof, publicSignals, commitment };
}

export async function computeDocumentHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return '0x' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
