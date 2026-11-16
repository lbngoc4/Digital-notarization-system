import { ZKProver } from '../src/prover';
import { ZKVerifier } from '../src/verifier';
import { IssuerSim, randomSecret } from './helpers';
import { didToField } from '../src/did';

const HOLDER = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const OTHER = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const YEAR = new Date().getUTCFullYear();
const CITIZEN_ID = '001085012345';
const DID = 'did:key:zCitizenOne';

describe('AgeAndIdentityProof (real Groth16 proofs)', () => {
  let prover: ZKProver;
  let verifier: ZKVerifier;
  let issuer: IssuerSim;

  beforeAll(async () => {
    prover = new ZKProver();
    await prover.init();
    verifier = new ZKVerifier();
    await verifier.init();
    issuer = await IssuerSim.create();
  });

  const prove = (over: Partial<Parameters<ZKProver['generateProof']>[0]> = {}) =>
    prover.generateProof({
      attestation: issuer.attest(1985, CITIZEN_ID, DID),
      secret: randomSecret(),
      currentYear: YEAR,
      holderAddress: HOLDER,
      ...over,
    });

  test('adult with a valid issuer attestation: proof verifies and exposes the expected signals', async () => {
    const secret = randomSecret();
    const pkg = await prove({ secret });
    expect(await verifier.verifyProof(pkg.proof, pkg.publicSignals)).toBe(true);

    const [ax, ay, year, minAge, commitment, holder, didHash] = pkg.publicSignals;
    expect(ax).toBe(issuer.publicKey.x);
    expect(ay).toBe(issuer.publicKey.y);
    expect(year).toBe(String(YEAR));
    expect(minAge).toBe('18');
    expect(commitment).toBe(prover.commitment(CITIZEN_ID, secret));
    expect(BigInt(holder)).toBe(BigInt(HOLDER));
    expect(didHash).toBe(didToField(DID));
    // private inputs must not leak into the public signals
    expect(pkg.publicSignals).not.toContain('1985');
    expect(pkg.publicSignals).not.toContain(String(BigInt(CITIZEN_ID)));
  });

  test('under-age citizen cannot produce a proof', async () => {
    await expect(prove({ attestation: issuer.attest(YEAR - 10, CITIZEN_ID, DID) })).rejects.toThrow();
  });

  test('exactly 18 is accepted', async () => {
    const pkg = await prove({ attestation: issuer.attest(YEAR - 18, CITIZEN_ID, DID) });
    expect(await verifier.verifyProof(pkg.proof, pkg.publicSignals)).toBe(true);
  });

  test('cannot lie about the birth year: attestation signed for 2015 but claimed as 1980', async () => {
    const honest = issuer.attest(YEAR - 10, CITIZEN_ID, DID);
    await expect(prove({ attestation: { ...honest, birthYear: '1980' } })).rejects.toThrow();
  });

  test('cannot swap in someone else\'s citizen ID', async () => {
    const honest = issuer.attest(1985, CITIZEN_ID, DID);
    await expect(prove({ attestation: { ...honest, citizenId: '079090023456' } })).rejects.toThrow();
  });

  test('attestation signed by a different (untrusted) key cannot be passed off as the issuer\'s', async () => {
    const rogue = await IssuerSim.create();
    const forged = rogue.attest(1985, CITIZEN_ID, DID);
    // claim the real issuer's public key with the rogue's signature
    await expect(prove({ attestation: { ...forged, issuerPublicKey: issuer.publicKey } })).rejects.toThrow();
  });

  test('a proof made for the rogue issuer verifies cryptographically but is rejected by the signal check', async () => {
    const rogue = await IssuerSim.create();
    const pkg = await prove({ attestation: rogue.attest(1985, CITIZEN_ID, DID) });
    expect(await verifier.verifyProof(pkg.proof, pkg.publicSignals)).toBe(true);
    const err = verifier.checkSignals(pkg.publicSignals, { issuerKey: issuer.publicKey, currentYear: YEAR, holderAddress: HOLDER, did: DID });
    expect(err).toBe('Untrusted issuer');
  });

  test('proof is bound to its wallet: changing the address breaks verification', async () => {
    const pkg = await prove();
    const tampered = [...pkg.publicSignals];
    tampered[5] = BigInt(OTHER).toString();
    expect(await verifier.verifyProof(pkg.proof, tampered)).toBe(false);
    expect(
      verifier.checkSignals(pkg.publicSignals, { issuerKey: issuer.publicKey, currentYear: YEAR, holderAddress: OTHER, did: DID }),
    ).toBe('Proof bound to another address');
  });

  test('tampering with the commitment or the year breaks verification', async () => {
    const pkg = await prove();
    for (const idx of [2, 3, 4, 6]) {
      const tampered = [...pkg.publicSignals];
      tampered[idx] = (BigInt(tampered[idx]) + BigInt(1)).toString();
      expect(await verifier.verifyProof(pkg.proof, tampered)).toBe(false);
    }
  });

  test('attestation is bound to the DID it was issued to: it cannot be re-targeted at another DID', async () => {
    const honest = issuer.attest(1985, CITIZEN_ID, DID);
    await expect(prove({ attestation: { ...honest, didHash: didToField('did:key:zSomeoneElse') } })).rejects.toThrow();
  });

  test('a proof for DID A is rejected when shown with the credential of DID B', async () => {
    const pkg = await prove();
    const err = verifier.checkSignals(pkg.publicSignals, {
      issuerKey: issuer.publicKey, currentYear: YEAR, holderAddress: HOLDER, did: 'did:key:zMinorWithOwnCredential',
    });
    expect(err).toBe('Proof bound to another identity (DID)');
  });

  test('different secrets give unlinkable commitments for the same citizen', async () => {
    const a = await prove();
    const b = await prove();
    expect(a.commitment).not.toBe(b.commitment);
  });
});
