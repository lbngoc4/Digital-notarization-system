import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import * as fs from 'fs';
import { isProduction } from '../../config/security';

export interface NotaryAccount {
  id: string;
  username: string;
  /** `scrypt$N$r$p$salt(b64)$hash(b64)`: salted, memory-hard. Never a plain or unsalted hash. */
  passwordHash: string;
  name: string;
  /** Notary's decentralized identifier, recorded with every signature they make */
  did: string;
  /** Wallet address stored with the signature */
  address: string;
  /** Certificate authority this notary's certificate was issued by */
  caProvider: string;
  /** `admin` runs the system (notaries, profiles, pause, revocation) and never notarizes; default `notary` */
  role?: 'notary' | 'admin';
}

const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 32;

/** Hash a password with a fresh random salt. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64'), hash.toString('base64')].join('$');
}

/** Constant-time check against a stored hash. Malformed hashes never match. */
export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, n, r, p, salt, hash] = String(stored).split('$');
    if (scheme !== 'scrypt' || !salt || !hash) return false;
    const saltBytes = Buffer.from(salt, 'base64');
    const expected = Buffer.from(hash, 'base64');
    // A degenerate hash (empty salt or digest) must never verify: an empty digest would equal an empty result
    if (saltBytes.length < 8 || expected.length < 16) return false;
    const cost = { N: Number(n), r: Number(r), p: Number(p) };
    if (![cost.N, cost.r, cost.p].every(Number.isInteger) || cost.N < 2 || cost.N > 1 << 20 || cost.r < 1 || cost.r > 32 || cost.p < 1 || cost.p > 16) return false;
    const actual = scryptSync(password, saltBytes, expected.length, cost);
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** Used when the username does not exist, so the response time does not reveal which usernames are real. */
export const DUMMY_HASH = hashPassword(randomBytes(8).toString('hex'));

/**
 * Demo notaries: development only. Addresses are Hardhat accounts #1 and #2 (the ones that receive NOTARY_ROLE in
 * deploy.ts). The password comes from NOTARY_DEMO_PASSWORD or the well-known demo value, and is hashed at startup.
 */
function demoAccounts(): NotaryAccount[] {
  const password = process.env.NOTARY_DEMO_PASSWORD || 'notary123';
  return [
    {
      id: 'notary-1',
      username: 'notary1',
      passwordHash: hashPassword(password),
      name: 'Nguyen Thi Lan',
      did: 'did:notary:vnpt_ca_01',
      address: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
      caProvider: 'VNPT-CA',
    },
    {
      id: 'notary-2',
      username: 'notary2',
      passwordHash: hashPassword(password),
      name: 'Tran Minh Quan',
      did: 'did:notary:viettel_ca_01',
      address: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
      caProvider: 'Viettel-CA',
    },
  ];
}

/** Demo administrator: Hardhat account #0, the deployer, which holds ADMIN_ROLE on the contract. Development only. */
function demoAdmin(): NotaryAccount {
  return {
    id: 'admin-1',
    username: 'admin1',
    passwordHash: hashPassword(process.env.ADMIN_DEMO_PASSWORD || 'admin123'),
    name: 'System Administrator',
    did: 'did:admin:system_01',
    address: '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266',
    caProvider: 'n/a',
    role: 'admin',
  };
}

function validate(accounts: any): NotaryAccount[] {
  if (!Array.isArray(accounts) || accounts.length === 0) throw new Error('notary accounts file must be a non-empty array');
  const ids = new Set<string>();
  for (const a of accounts) {
    for (const k of ['id', 'username', 'passwordHash', 'name', 'did', 'address', 'caProvider']) {
      if (typeof a?.[k] !== 'string' || !a[k]) throw new Error(`notary account is missing "${k}"`);
    }
    if (!a.passwordHash.startsWith('scrypt$')) throw new Error(`notary ${a.id}: passwordHash must be an scrypt hash (npm run hash-password)`);
    if (a.role !== undefined && a.role !== 'notary' && a.role !== 'admin') throw new Error(`account ${a.id}: role must be "notary" or "admin"`);
    if (ids.has(a.id)) throw new Error(`duplicate notary id ${a.id}`);
    ids.add(a.id);
  }
  return accounts;
}

let cache: NotaryAccount[] | undefined;

/**
 * Notary directory. Loaded lazily (after .env is read) and cached.
 *  - NOTARY_ACCOUNTS_FILE set: accounts come from that JSON file (hashed passwords)
 *  - otherwise, outside production: the built-in demo accounts
 *  - otherwise (production): refuse, there is no safe default
 */
export function getNotaryAccounts(): NotaryAccount[] {
  return allAccounts().filter((a) => a.role !== 'admin');
}

/** Administrator accounts: same directory, role "admin". They sign in like a notary but never act as one. */
export function getAdminAccounts(): NotaryAccount[] {
  return allAccounts().filter((a) => a.role === 'admin');
}

function allAccounts(): NotaryAccount[] {
  if (cache) return cache;
  const file = process.env.NOTARY_ACCOUNTS_FILE;
  if (file) {
    cache = validate(JSON.parse(fs.readFileSync(file, 'utf8')));
  } else if (!isProduction()) {
    cache = [...demoAccounts(), demoAdmin()];
  } else {
    throw new Error('NOTARY_ACCOUNTS_FILE is required in production');
  }
  return cache;
}

/** For tests */
export function resetNotaryAccountsCache() {
  cache = undefined;
}
