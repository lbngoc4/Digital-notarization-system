import axios from 'axios';
import { ed25519 } from '@noble/curves/ed25519';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex } from '@noble/hashes/utils';
import { IdentityService } from './identity.service';

jest.mock('axios');

const sortKeys = (o: any): any =>
  typeof o !== 'object' || o === null
    ? o
    : Array.isArray(o)
      ? o.map(sortKeys)
      : Object.keys(o).sort().reduce((r: any, k) => ((r[k] = sortKeys(o[k])), r), {});

describe('IdentityService.verifyVC', () => {
  const issuerDid = 'did:key:zTestIssuer';
  let service: IdentityService;
  let privateKey: Uint8Array;
  let publicKey: Uint8Array;

  const sign = async (unsigned: any) => {
    const hash = sha256(new TextEncoder().encode(JSON.stringify(sortKeys(unsigned))));
    const sig = await ed25519.sign(hash, privateKey);
    return { ...unsigned, proof: { proofValue: Buffer.from(sig).toString('base64url') } };
  };

  const baseVc = () => ({
    id: 'urn:uuid:1',
    issuer: { id: issuerDid },
    expirationDate: new Date(Date.now() + 86_400_000).toISOString(),
    credentialSubject: { id: 'did:key:zCitizen', birthYear: 1990 },
  });

  beforeEach(() => {
    privateKey = ed25519.utils.randomPrivateKey();
    publicKey = ed25519.getPublicKey(privateKey);
    (axios.get as jest.Mock).mockResolvedValue({ data: { did: issuerDid, publicKey: bytesToHex(publicKey) } });
    service = new IdentityService({ get: () => 'http://issuer' } as any);
  });

  it('accepts a correctly signed credential', async () => {
    expect((await service.verifyVC(await sign(baseVc()))).valid).toBe(true);
  });

  it('rejects a tampered credential', async () => {
    const vc: any = await sign(baseVc());
    vc.credentialSubject.birthYear = 2010;
    expect(await service.verifyVC(vc)).toEqual({ valid: false, errors: ['Invalid signature'] });
  });

  it('rejects a credential signed by another key', async () => {
    const unsigned = baseVc();
    const vc = await sign(unsigned);
    privateKey = ed25519.utils.randomPrivateKey(); // attacker key
    const forged = await sign(unsigned);
    expect((await service.verifyVC(vc)).valid).toBe(true);
    expect((await service.verifyVC(forged)).valid).toBe(false);
  });

  it('rejects an untrusted issuer, expired or unsigned credential', async () => {
    expect((await service.verifyVC(await sign({ ...baseVc(), issuer: { id: 'did:key:zEvil' } }))).errors).toEqual(['Untrusted issuer']);
    expect((await service.verifyVC(await sign({ ...baseVc(), expirationDate: '2000-01-01T00:00:00Z' }))).errors).toEqual(['Credential expired']);
    expect((await service.verifyVC(baseVc())).valid).toBe(false);
    expect((await service.verifyVC(undefined)).valid).toBe(false);
  });
});
