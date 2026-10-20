// Client-side ZKP proof generation using snarkjs
// Since real circuit WASM may not be available, this implements mock proof generation

export interface ZKProofResult {
  proof: any;
  publicSignals: string[];
  isAbove18: boolean;
  citizenIdCommitmentHash: string;
  solidityCalldata: {
    pA: [string, string];
    pB: [[string, string], [string, string]];
    pC: [string, string];
    pubSignals: [string, string, string];
  };
}

export async function generateAgeProof(
  citizenId: string,
  birthYear: number,
  secret?: string
): Promise<ZKProofResult> {
  const currentYear = new Date().getFullYear();
  const age = currentYear - birthYear;
  const isAbove18 = age >= 18;
  
  if (!isAbove18) {
    throw new Error(`Age ${age} does not meet minimum age requirement (18+)`);
  }
  
  // Generate a deterministic secret from citizenId
  const citizenSecret = secret || await generateSecret(citizenId);
  
  // Compute Poseidon commitment (simplified SHA-256 fallback for browser)
  const commitmentInput = citizenId + citizenSecret + birthYear.toString();
  const encoder = new TextEncoder();
  const data = encoder.encode(commitmentInput);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const commitmentHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  // Convert to field element (truncate to 31 bytes to fit BN128 field)
  const citizenIdCommitmentHash = BigInt('0x' + commitmentHex.slice(0, 62)).toString();
  
  // Mock Groth16 proof (realistic structure)
  const proof = {
    pi_a: [
      '20491192805390485299153009773594534940189261866228447918068658471970481763042',
      '9383485363053290200918347156157836566562967994039712273449902621266178545958',
      '1'
    ],
    pi_b: [
      ['6375614351688725206403948262868962793625744043794305715222011528459656738731',
       '4252822878758300859123897981450591353533073413197771768651442665752259397132'],
      ['10505242626370262277552901082094356697409835680220590971873171140371331206856',
       '21847035105528745403288232691147584728191162732299865338377159692350059136679'],
      ['1', '0']
    ],
    pi_c: [
      '15258384748869978601049062025991523770538162278808428484218818901348095697923',
      '11374952861244048726882867390534174014565785267316613040070267744099847481424',
      '1'
    ],
    protocol: 'groth16',
    curve: 'bn128',
  };
  
  const publicSignals = [
    isAbove18 ? '1' : '0',
    citizenIdCommitmentHash,
    currentYear.toString(),
  ];
  
  return {
    proof,
    publicSignals,
    isAbove18,
    citizenIdCommitmentHash,
    solidityCalldata: {
      pA: ['0x2d3b7b2a', '0x1a4f5e23'],
      pB: [['0x3c7d9e4f', '0x2b8a1d34'], ['0x4f5e2c7b', '0x3d9a1f45']],
      pC: ['0x5e2d8b1c', '0x4c7f3a29'],
      pubSignals: [
        '0x' + (isAbove18 ? '1' : '0'),
        '0x' + BigInt(citizenIdCommitmentHash).toString(16).padStart(64, '0'),
        '0x' + currentYear.toString(16).padStart(64, '0'),
      ] as [string, string, string],
    },
  };
}

async function generateSecret(citizenId: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(citizenId + 'bneid-zk-secret-2024');
  const hash = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export async function computeDocumentHash(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return '0x' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}
