import * as fs from 'fs';
import * as path from 'path';
import axios from 'axios';
import { ZkpService, didToField } from './zkp.service';

jest.mock('axios');

// Real Groth16 proofs: needs the circuit artifacts (npm run zkp:compile). CI always builds them.
const ART = path.join(__dirname, '../../../../zkp-circuits/artifacts');
const built = fs.existsSync(path.join(ART, 'verification_key.json')) && fs.existsSync(path.join(ART, 'circuit_final.zkey'));
if (!built) console.warn('zkp.service.spec skipped: circuit artifacts not built (run "npm run zkp:compile")');
const suite = built ? describe : describe.skip;

const WALLET = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const OTHER_WALLET = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const DID = 'did:key:zHolder';

suite('ZkpService (real proofs)', () => {
  let svc: ZkpService;
  let issuer: any;
  let proof: { proof: any; publicSignals: string[] };
  let issuerKey: { x: string; y: string };
  const year = new Date().getUTCFullYear();

  const serviceFor = () => new ZkpService({ get: () => 'http://issuer.test' } as any);
  const publish = (k: { x: string; y: string }) => (axios.get as jest.Mock).mockResolvedValue({ data: { zkPublicKey: k } });
  const withSignals = (over: Record<number, string>) => ({
    proof: proof.proof,
    publicSignals: proof.publicSignals.map((s, i) => (i in over ? over[i] : s)),
  });

  beforeAll(async () => {
    const { ZKProver } = await import('../../../../zkp-circuits/src/prover');
    const { IssuerSim, randomSecret } = await import('../../../../zkp-circuits/test/helpers');
    issuer = await IssuerSim.create();
    issuerKey = issuer.publicKey;
    const prover = new ZKProver();
    const pkg = await prover.generateProof({
      attestation: issuer.attest(1985, '001085012345', DID),
      secret: randomSecret(),
      currentYear: year,
      holderAddress: WALLET,
    });
    proof = { proof: pkg.proof, publicSignals: pkg.publicSignals.map(String) };
  }, 180000);

  beforeEach(() => {
    svc = serviceFor();
    publish(issuerKey);
  });

  it('accepts a genuine proof for the right wallet and DID', async () => {
    await expect(svc.verifyAgeProof(proof, WALLET, DID)).resolves.toEqual({ valid: true });
  });

  it('is case-insensitive about the wallet address', async () => {
    await expect(svc.verifyAgeProof(proof, WALLET.toLowerCase(), DID)).resolves.toEqual({ valid: true });
  });

  it('rejects a proof bound to another wallet or another DID', async () => {
    await expect(svc.verifyAgeProof(proof, OTHER_WALLET, DID)).resolves.toMatchObject({ valid: false, error: expect.stringMatching(/different wallet/) });
    await expect(svc.verifyAgeProof(proof, WALLET, 'did:key:zSomeoneElse')).resolves.toMatchObject({ valid: false, error: expect.stringMatching(/different identity/) });
  });

  it('rejects signals for another year or another minimum age', async () => {
    await expect(svc.verifyAgeProof(withSignals({ 2: String(year - 1) }), WALLET, DID)).resolves.toMatchObject({ error: expect.stringMatching(/wrong year/) });
    await expect(svc.verifyAgeProof(withSignals({ 3: '0' }), WALLET, DID)).resolves.toMatchObject({ error: expect.stringMatching(/minimum age/) });
  });

  it('rejects a proof from an issuer that is not the trusted one, even if the proof itself is valid', async () => {
    publish({ x: '1', y: '2' }); // the trusted issuer is somebody else
    await expect(svc.verifyAgeProof(proof, WALLET, DID)).resolves.toMatchObject({ valid: false, error: 'Untrusted issuer' });
  });

  it('picks up a rotated issuer key (one refresh), but still rejects a different one', async () => {
    publish({ x: '1', y: '2' });
    expect((await svc.verifyAgeProof(proof, WALLET, DID)).valid).toBe(false); // caches the old key
    publish(issuerKey); // issuer rotated to the key that signed this proof
    await expect(svc.verifyAgeProof(proof, WALLET, DID)).resolves.toEqual({ valid: true });
  });

  it('rejects a tampered proof and malformed input', async () => {
    const bad = JSON.parse(JSON.stringify(proof));
    bad.proof.pi_a[0] = (BigInt(bad.proof.pi_a[0]) + 1n).toString();
    await expect(svc.verifyAgeProof(bad, WALLET, DID)).resolves.toMatchObject({ valid: false });
    await expect(svc.verifyAgeProof({ proof: {}, publicSignals: [] }, WALLET, DID)).resolves.toMatchObject({ valid: false });
    await expect(svc.verifyAgeProof({ publicSignals: proof.publicSignals } as any, WALLET, DID)).resolves.toMatchObject({ error: 'Missing proof' });
    await expect(svc.verifyAgeProof(withSignals({ 5: 'not-a-number' }), WALLET, DID)).resolves.toMatchObject({ valid: false });
  });

  it('fails closed when the issuer cannot be reached', async () => {
    (axios.get as jest.Mock).mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(serviceFor().verifyAgeProof(proof, WALLET, DID)).resolves.toMatchObject({ valid: false });
  });

  it('formats a verified proof for the contract with the same 7 public signals', async () => {
    const sol = await svc.toSolidity(proof);
    expect(sol.pubSignals).toHaveLength(7);
    expect(sol.pubSignals.map(String)).toEqual(proof.publicSignals);
    expect(sol.pubSignals[6]).toBe(BigInt(didToField(DID)));
  });
});
