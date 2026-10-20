import { ZKProver } from '../src/prover';
import { ZKVerifier } from '../src/verifier';

describe('ZKP Prover & Verifier', () => {
  let prover: ZKProver;
  let verifier: ZKVerifier;
  
  beforeAll(async () => {
    prover = new ZKProver();
    await prover.init();
    verifier = new ZKVerifier();
    await verifier.init();
  });
  
  test('should generate proof for valid adult citizen', async () => {
    const proof = await prover.generateProof({
      birthYear: 1990,
      currentYear: 2024,
      citizenIdSecret: 'deadbeef1234567890abcdef12345678',
      rawCitizenId: '001085012345',
      minAge: 18,
    });
    expect(proof).toBeDefined();
    expect(proof.proof).toBeDefined();
    expect(proof.publicSignals).toHaveLength(3);
    expect(proof.publicSignals[0]).toBe('1'); // isAbove18
  });
  
  test('should throw for underage citizen', async () => {
    await expect(prover.generateProof({
      birthYear: 2010,
      currentYear: 2024,
      citizenIdSecret: 'abcdef1234567890',
      rawCitizenId: '001096045678',
      minAge: 18,
    })).rejects.toThrow('Age constraint violated');
  });
  
  test('should verify a valid proof', async () => {
    const proofPackage = await prover.generateProof({
      birthYear: 1985,
      currentYear: 2024,
      citizenIdSecret: 'cafebabe12345678',
      rawCitizenId: '079090023456',
      minAge: 18,
    });
    const isValid = await verifier.verifyProof(proofPackage.proof, proofPackage.publicSignals);
    expect(isValid).toBe(true);
  });
});
