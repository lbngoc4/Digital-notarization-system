import { keccak256, getAddress } from 'ethers';
import { CASE_PROFILES, CaseProfile, checkParties, findProfile, partiesRoot, partyLeaf, profileHash, profileKey, roleKey } from './case-profile';

const POA = findProfile('POA')!;
const A = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const B = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const C = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

describe('case profiles', () => {
  it('has a POA profile with an ordered principal and agent, party signatures and sequential signing', () => {
    expect(POA.roles.map((r) => r.name)).toEqual(['PRINCIPAL', 'AGENT']);
    expect(POA.signing).toBe('SEQUENTIAL');
    expect(POA.partySignatures).toBe(true);
    expect(POA.legalBasis.length).toBeGreaterThan(0);
  });

  it('gives every profile a distinct on-chain key', () => {
    const keys = CASE_PROFILES.map(profileKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('hashes the whole rule set: any change to a rule changes the hash, and a new version changes the key', () => {
    const base = profileHash(POA);
    expect(profileHash({ ...POA })).toBe(base);
    expect(profileHash({ ...POA, signing: 'PARALLEL' })).not.toBe(base);
    expect(profileHash({ ...POA, partySignatures: false })).not.toBe(base);
    expect(profileHash({ ...POA, roles: [...POA.roles].reverse() })).not.toBe(base);
    expect(profileHash({ ...POA, channels: ['IN_PERSON'] })).not.toBe(base);
    expect(profileKey({ ...POA, version: POA.version + 1 })).not.toBe(profileKey(POA));
  });

  it('the hash does not depend on the order the object keys were written in', () => {
    const shuffled: any = {};
    for (const k of Object.keys(POA).reverse()) shuffled[k] = (POA as any)[k];
    expect(profileHash(shuffled as CaseProfile)).toBe(profileHash(POA));
  });
});

describe('checkParties (same rules as the contract)', () => {
  const ok = [{ role: 'PRINCIPAL', address: A }, { role: 'AGENT', address: B }];

  it('accepts one principal and one agent, in order', () => {
    expect(checkParties(POA, ok)).toBeNull();
  });
  it('rejects an empty list, a missing role, an extra party and an unknown role', () => {
    expect(checkParties(POA, [])).toMatch(/at least one/);
    expect(checkParties(POA, [ok[0]])).toMatch(/AGENT/);
    expect(checkParties(POA, [...ok, { role: 'AGENT', address: C }])).toMatch(/AGENT/);
    expect(checkParties(POA, [ok[0], { role: 'WITNESS', address: B }])).toMatch(/does not exist/);
  });
  it('rejects roles out of order and the same wallet twice (any letter case)', () => {
    expect(checkParties(POA, [ok[1], ok[0]])).toMatch(/order/);
    expect(checkParties(POA, [ok[0], { role: 'AGENT', address: A.toLowerCase() }])).toMatch(/twice/);
  });
});

describe('parties root (must equal NotarizationWorkflow._partiesRoot)', () => {
  const p = (address: string, role: string, commitment: string) => ({ address, role, commitment });
  const a = p(A, 'PRINCIPAL', '111');
  const b = p(B, 'AGENT', '222');
  const c = p(C, 'AGENT', '333');

  it('one party: the root is the leaf', () => {
    expect(partiesRoot([a])).toBe(partyLeaf(a));
  });
  it('two parties: sorted-pair hash of the two leaves', () => {
    const [x, y] = [partyLeaf(a), partyLeaf(b)].sort((m, n) => (BigInt(m) < BigInt(n) ? -1 : 1));
    expect(partiesRoot([a, b])).toBe(keccak256('0x' + x.slice(2) + y.slice(2)));
  });
  it('three parties: the odd leaf is carried up', () => {
    const ab = partiesRoot([a, b]);
    const [x, y] = [ab, partyLeaf(c)].sort((m, n) => (BigInt(m) < BigInt(n) ? -1 : 1));
    expect(partiesRoot([a, b, c])).toBe(keccak256('0x' + x.slice(2) + y.slice(2)));
  });
  it('changes when any party, role or commitment changes', () => {
    const base = partiesRoot([a, b]);
    expect(partiesRoot([a, p(B, 'AGENT', '223')])).not.toBe(base);
    expect(partiesRoot([a, p(B, 'PRINCIPAL', '222')])).not.toBe(base);
    expect(partiesRoot([a, p(C, 'AGENT', '222')])).not.toBe(base);
  });
  it('an address in any letter case is the same party', () => {
    expect(partyLeaf(p(A.toLowerCase(), 'AGENT', '1'))).toBe(partyLeaf(p(getAddress(A), 'AGENT', '1')));
  });
  it('refuses an empty case', () => {
    expect(() => partiesRoot([])).toThrow();
  });
});
