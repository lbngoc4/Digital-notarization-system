import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { webcrypto } from 'crypto';
import * as x509 from '@peculiar/x509';
import { PKIService, SignedPayload } from './pki.service';

const payload = (over: Partial<SignedPayload> = {}): SignedPayload => ({
  v: 1,
  requestId: 'req-1',
  docHash: '0x' + 'ab'.repeat(32),
  videoSessionHash: '0x' + 'cd'.repeat(32),
  citizenDid: 'did:key:zCitizen',
  notaryDid: 'did:notary:vnpt_ca_01', // notary-1 (VNPT-CA)
  caProvider: 'VNPT-CA',
  signedAt: new Date().toISOString(),
  ...over,
});
const expected = { requestId: 'req-1', docHash: '0x' + 'ab'.repeat(32), videoSessionHash: '0x' + 'cd'.repeat(32), citizenDid: 'did:key:zCitizen' };

describe('PKIService (real ECDSA + X.509, simulated CAs)', () => {
  let pki: PKIService;
  let storeFile: string;

  beforeAll(async () => {
    storeFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pki-')), 'ca-store.json');
    process.env.CA_STORE_PATH = storeFile;
    pki = new PKIService();
    await pki.init();
  });

  it('accepts a genuine signature made with the notary\'s CA-issued certificate', async () => {
    const env = await pki.signAsNotary('notary-1', payload());
    const r = await pki.validateEnvelope(env, expected);
    expect(r.errors).toEqual([]);
    expect(r.valid).toBe(true);
    expect(r.signer?.did).toBe('did:notary:vnpt_ca_01');
    expect(r.caProvider).toBe('VNPT-CA');
    expect(env.signature).toMatch(/^[0-9a-f]{128}$/);
  });

  it('is not just "valid whatever you send": random signature bytes are rejected', async () => {
    const env = await pki.signAsNotary('notary-1', payload());
    const bad = { ...env, signature: 'ab'.repeat(64) };
    expect((await pki.validateEnvelope(bad, expected)).errors).toContain('Signature does not match the signed content');
    expect((await pki.validateEnvelope({ ...env, signature: 'xyz' }, expected)).valid).toBe(false);
  });

  it('rejects a valid signature replayed onto a different document, video or request', async () => {
    const env = await pki.signAsNotary('notary-1', payload());
    expect((await pki.validateEnvelope(env, { ...expected, docHash: '0x' + '11'.repeat(32) })).errors).toContain('Signature is for a different document');
    expect((await pki.validateEnvelope(env, { ...expected, videoSessionHash: '0x' + '22'.repeat(32) })).errors).toContain('Signature is for a different video session');
    expect((await pki.validateEnvelope(env, { ...expected, requestId: 'other' })).errors).toContain('Signature is for a different request');
  });

  it('detects tampering with the signed payload', async () => {
    const env = await pki.signAsNotary('notary-1', payload());
    const tampered = { ...env, payload: { ...env.payload, docHash: '0x' + '11'.repeat(32) } };
    const r = await pki.validateEnvelope(tampered, { ...expected, docHash: tampered.payload.docHash });
    expect(r.valid).toBe(false);
    expect(r.errors).toContain('Signature does not match the signed content');
  });

  it('rejects another notary\'s certificate swapped into the envelope', async () => {
    const env1 = await pki.signAsNotary('notary-1', payload());
    const env2 = await pki.signAsNotary('notary-2', payload({ notaryDid: 'did:notary:viettel_ca_01', caProvider: 'VIETTEL-CA' }));
    const swapped = { ...env1, certChain: env2.certChain };
    const r = await pki.validateEnvelope(swapped, expected);
    expect(r.valid).toBe(false);
  });

  it('rejects a certificate chained to a rogue CA that merely uses the same names', async () => {
    const env = await pki.signAsNotary('notary-1', payload());
    const real = new x509.X509Certificate(env.certChain[0]);
    const alg = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
    const rogueCa = (await webcrypto.subtle.generateKey(alg, true, ['sign', 'verify'])) as CryptoKeyPair;
    const rogueLeaf = (await webcrypto.subtle.generateKey(alg, true, ['sign', 'verify'])) as CryptoKeyPair;
    const forgedLeaf = await x509.X509CertificateGenerator.create({
      serialNumber: '0abc',
      subject: real.subject,
      issuer: real.issuer, // claims to be issued by the real VNPT CA
      notBefore: new Date(Date.now() - 1000),
      notAfter: new Date(Date.now() + 86_400_000),
      signingAlgorithm: alg,
      publicKey: rogueLeaf.publicKey,
      signingKey: rogueCa.privateKey,
      extensions: [
        new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
        new x509.SubjectAlternativeNameExtension([{ type: 'url', value: 'did:notary:vnpt_ca_01' }]),
      ],
    });
    // sign the (valid-looking) payload with the rogue leaf key
    const { canonicalPayload } = await import('./pki.service');
    const sig = await webcrypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, rogueLeaf.privateKey, canonicalPayload(env.payload));
    const forged = { ...env, signature: Buffer.from(sig).toString('hex'), certChain: [forgedLeaf.toString('pem')] };
    const r = await pki.validateEnvelope(forged, expected);
    expect(r.valid).toBe(false);
    expect(r.errors).toContain('Certificate signature does not verify against the CA root');
  });

  it('rejects signatures from a revoked certificate', async () => {
    const env = await pki.signAsNotary('notary-2', payload({ notaryDid: 'did:notary:viettel_ca_01', caProvider: 'VIETTEL-CA' }));
    expect((await pki.validateEnvelope(env, expected)).valid).toBe(true);
    await pki.revokeNotaryCertificate('notary-2');
    const r = await pki.validateEnvelope(env, expected);
    expect(r.valid).toBe(false);
    expect(r.errors).toContain('Signer certificate has been revoked');
  });

  it('persists the PKI: a restarted service validates signatures made before the restart', async () => {
    const env = await pki.signAsNotary('notary-1', payload({ requestId: 'req-persist' }));
    const again = new PKIService();
    await again.init();
    expect((await again.validateEnvelope(env, { ...expected, requestId: 'req-persist' })).valid).toBe(true);
  });
});
