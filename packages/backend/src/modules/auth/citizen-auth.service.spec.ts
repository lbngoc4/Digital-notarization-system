import 'reflect-metadata';
import { HDNodeWallet, Wallet } from "ethers";
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CitizenAuthService } from './citizen-auth.service';
import { AuthService } from './auth.service';
import { InitiateRequestDto } from '../notarization/dto/initiate-request.dto';

const cfg = (extra: Record<string, any> = {}) => ({ get: (k: string) => ({ chainId: 31337, jwtSecret: 'test-secret', ...extra })[k] }) as any;

const fields = (address: string) => ({
  citizenAddress: address,
  citizenDid: 'did:key:zCitizen',
  docHash: '0x' + 'ab'.repeat(32),
  documentType: 'POWER_OF_ATTORNEY',
});

async function signChallenge(wallet: { signTypedData: Wallet["signTypedData"] }, ch: ReturnType<CitizenAuthService['createChallenge']>) {
  const { domain, types, message } = ch.typedData;
  return wallet.signTypedData(domain, types, message);
}

describe('CitizenAuthService (wallet challenge)', () => {
  let svc: CitizenAuthService;
  let wallet: HDNodeWallet;

  beforeEach(() => {
    svc = new CitizenAuthService(cfg());
    wallet = Wallet.createRandom();
  });

  it('accepts the wallet owner signing the challenge', async () => {
    const f = fields(wallet.address);
    const ch = svc.createChallenge(f);
    expect(() => svc.verifyAndConsume(ch.nonce, 'x', f)).toThrow(); // consumed by the failed attempt below, so make a fresh one
    const ch2 = svc.createChallenge(f);
    const sig = await signChallenge(wallet, ch2);
    expect(() => svc.verifyAndConsume(ch2.nonce, sig, f)).not.toThrow();
  });

  it('refuses to replay the same nonce', async () => {
    const f = fields(wallet.address);
    const ch = svc.createChallenge(f);
    const sig = await signChallenge(wallet, ch);
    svc.verifyAndConsume(ch.nonce, sig, f);
    expect(() => svc.verifyAndConsume(ch.nonce, sig, f)).toThrow('expired or already used');
  });

  it('rejects a signature from a different wallet than the one claimed', async () => {
    const f = fields(wallet.address);
    const ch = svc.createChallenge(f);
    const sig = await signChallenge(Wallet.createRandom(), ch); // attacker signs the same message
    expect(() => svc.verifyAndConsume(ch.nonce, sig, f)).toThrow('does not match the citizen address');
  });

  it('rejects when the request differs from what was signed (document, DID or type)', async () => {
    for (const change of [{ docHash: '0x' + '11'.repeat(32) }, { citizenDid: 'did:key:zOther' }, { documentType: 'WILL' }]) {
      const f = fields(wallet.address);
      const ch = svc.createChallenge(f);
      const sig = await signChallenge(wallet, ch);
      expect(() => svc.verifyAndConsume(ch.nonce, sig, { ...f, ...change })).toThrow('does not match the signed challenge');
    }
  });

  it('a nonce cannot be reused after a failed attempt', async () => {
    const f = fields(wallet.address);
    const ch = svc.createChallenge(f);
    expect(() => svc.verifyAndConsume(ch.nonce, '0x' + '00'.repeat(65), f)).toThrow();
    const sig = await signChallenge(wallet, ch);
    expect(() => svc.verifyAndConsume(ch.nonce, sig, f)).toThrow('expired or already used');
  });

  it('rejects expired challenges and unknown nonces', async () => {
    const f = fields(wallet.address);
    const ch = svc.createChallenge(f);
    const sig = await signChallenge(wallet, ch);
    const real = Date.now;
    Date.now = () => real() + 6 * 60 * 1000;
    try {
      expect(() => svc.verifyAndConsume(ch.nonce, sig, f)).toThrow('expired or already used');
    } finally {
      Date.now = real;
    }
    expect(() => svc.verifyAndConsume('f'.repeat(32), sig, f)).toThrow('expired or already used');
  });

  it('a signature for another chain/app domain is not accepted', async () => {
    const f = fields(wallet.address);
    const ch = svc.createChallenge(f);
    const { types, message } = ch.typedData;
    const sig = await wallet.signTypedData({ name: 'Other App', version: '1', chainId: 31337 }, types, message);
    expect(() => svc.verifyAndConsume(ch.nonce, sig, f)).toThrow('does not match the citizen address');
  });
});

describe('citizen tokens', () => {
  const auth = new AuthService(cfg());
  it('are scoped to one request and are not notary tokens', () => {
    const t = auth.issueCitizenToken({ requestId: 'r1', address: '0xabc', roomId: 'room1' });
    expect(auth.verifyCitizenToken(t)).toEqual({ requestId: 'r1', address: '0xabc', roomId: 'room1' });
    expect(auth.verifyNotaryToken(t)).toBeNull();
    expect(auth.verifyCitizenToken('garbage')).toBeNull();
  });
});

describe('InitiateRequestDto validation', () => {
  const good = () => ({
    citizenDid: 'did:key:zCitizen',
    citizenAddress: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    docHash: '0x' + 'ab'.repeat(32),
    docName: 'contract.pdf',
    documentType: 'POWER_OF_ATTORNEY',
    zkpProof: {
      proof: { pi_a: ['1', '2', '1'], pi_b: [['1', '2'], ['3', '4'], ['1', '0']], pi_c: ['1', '2', '1'], protocol: 'groth16', curve: 'bn128' },
      publicSignals: ['1', '2', '3', '4', '5', '6', '7'],
    },
    vc: { id: 'x' },
    nonce: 'a'.repeat(32),
    walletSignature: '0x' + 'ab'.repeat(65),
  });
  const errorsFor = async (over: any) => (await validate(plainToInstance(InitiateRequestDto, { ...good(), ...over }), { whitelist: true })).length;

  it('accepts a well-formed request', async () => expect(await errorsFor({})).toBe(0));

  it('normalises the document hash to lower case (0xAB.. and 0xab.. are the same bytes32)', () => {
    const dto = plainToInstance(InitiateRequestDto, { ...good(), docHash: '0x' + 'AB'.repeat(32) });
    expect(dto.docHash).toBe('0x' + 'ab'.repeat(32));
  });

  it.each([
    ['bad DID', { citizenDid: 'not a did' }],
    ['bad address', { citizenAddress: '0x123' }],
    ['bad doc hash', { docHash: 'abc' }],
    ['bad document type', { documentType: 'drop table' }],
    ['empty name', { docName: '' }],
    ['VC is not an object', { vc: 'string' }],
    ['missing nonce', { nonce: undefined }],
    ['short signature', { walletSignature: '0x12' }],
    ['6 public signals', { zkpProof: { ...good().zkpProof, publicSignals: ['1', '2', '3', '4', '5', '6'] } }],
    ['non-numeric signal', { zkpProof: { ...good().zkpProof, publicSignals: ['1', '2', '3', '4', '5', '6', 'x'] } }],
    ['malformed proof', { zkpProof: { ...good().zkpProof, proof: { pi_a: ['1'] } } }],
    ['missing proof', { zkpProof: undefined }],
  ])('rejects %s', async (_n, over) => expect(await errorsFor(over as any)).toBeGreaterThan(0));
});
