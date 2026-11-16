import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import configuration from './configuration';
import { HARDHAT_DEV_KEY, allowedOrigins, checkSecurity } from './security';
import {
  getNotaryAccounts,
  hashPassword,
  resetNotaryAccountsCache,
  verifyPassword,
} from '../modules/auth/notary-accounts';

const goodProd = () => ({
  NODE_ENV: 'production',
  JWT_SECRET: 'x'.repeat(48),
  PRIVATE_KEY: '0x' + '12'.repeat(32),
  FRONTEND_URL: 'https://notary.example.vn',
  NOTARY_ACCOUNTS_FILE: '/etc/notary/accounts.json',
  CA_STORE_PATH: '/var/lib/notary/ca.json',
  HARDHAT_RPC_URL: 'https://rpc.example.vn',
  STORAGE_MASTER_KEY: 'ab'.repeat(32),
});

describe('checkSecurity (startup)', () => {
  it('accepts a fully configured production environment', () => {
    expect(checkSecurity(goodProd()).errors).toEqual([]);
  });

  it('refuses production with nothing configured, and says what is missing', () => {
    const { errors } = checkSecurity({ NODE_ENV: 'production' });
    const text = errors.join('\n');
    for (const needle of ['JWT_SECRET', 'PRIVATE_KEY', 'FRONTEND_URL or CORS_ORIGINS', 'NOTARY_ACCOUNTS_FILE', 'CA_STORE_PATH', 'HARDHAT_RPC_URL', 'STORAGE_MASTER_KEY']) {
      expect(text).toContain(needle);
    }
  });

  it.each([
    ['published JWT secret (old default)', { JWT_SECRET: 'bneid-notarization-secret-2024' }, 'JWT_SECRET'],
    ['short JWT secret', { JWT_SECRET: 'short' }, 'at least 32'],
    ['malformed storage master key', { STORAGE_MASTER_KEY: 'tooshort' }, 'STORAGE_MASTER_KEY'],
    ['publicly known Hardhat key', { PRIVATE_KEY: HARDHAT_DEV_KEY }, 'publicly known'],
    ['malformed private key', { PRIVATE_KEY: '0x1234' }, 'PRIVATE_KEY'],
    ['wildcard CORS', { FRONTEND_URL: '*' }, 'CORS_ORIGINS'],
    ['offline mode', { OFFLINE_MODE: 'true' }, 'OFFLINE_MODE'],
  ])('refuses production with %s', (_n, over, needle) => {
    const { errors } = checkSecurity({ ...goodProd(), ...over });
    expect(errors.join('\n')).toContain(needle);
  });

  it('refuses a notary accounts file that does not exist', () => {
    expect(checkSecurity(goodProd(), () => false).errors.join()).toContain('NOTARY_ACCOUNTS_FILE');
  });

  it('only warns in development, so a fresh checkout still starts', () => {
    const r = checkSecurity({});
    expect(r.errors).toEqual([]);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
});

describe('allowedOrigins (CORS)', () => {
  it('uses the configured origins, trims, and never allows "*"', () => {
    expect(allowedOrigins({ CORS_ORIGINS: 'https://a.example/, https://b.example ,*' })).toEqual(['https://a.example', 'https://b.example']);
    expect(allowedOrigins({ FRONTEND_URL: 'https://a.example' })).toEqual(['https://a.example']);
  });
  it('defaults to the local frontend in development and to nothing in production', () => {
    expect(allowedOrigins({})).toContain('http://localhost:3002');
    expect(allowedOrigins({ NODE_ENV: 'production' })).toEqual([]);
  });
});

describe('configuration secrets', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });

  it('has no baked-in secret: production gets none, development a random per-process one', () => {
    delete process.env.JWT_SECRET;
    delete process.env.PRIVATE_KEY;
    process.env.NODE_ENV = 'production';
    const prod: any = configuration();
    expect(prod.jwtSecret).toBe('');
    expect(prod.privateKey).toBe('');

    process.env.NODE_ENV = 'development';
    const dev: any = configuration();
    expect(dev.jwtSecret).toHaveLength(64);
    expect(['bneid-notarization-secret-2024', 'bneid-secret-2024']).not.toContain(dev.jwtSecret);
    expect((configuration() as any).jwtSecret).toBe(dev.jwtSecret); // stable within the process
    expect(dev.privateKey).toBe(HARDHAT_DEV_KEY);
  });
});

describe('password hashing (scrypt)', () => {
  it('uses a random salt and verifies only the right password', () => {
    const a = hashPassword('correct horse battery');
    const b = hashPassword('correct horse battery');
    expect(a).not.toBe(b);
    expect(a.startsWith('scrypt$')).toBe(true);
    expect(verifyPassword('correct horse battery', a)).toBe(true);
    expect(verifyPassword('correct horse batterz', a)).toBe(false);
    expect(verifyPassword('', a)).toBe(false);
  });

  it('never matches malformed or legacy (unsalted SHA-256) hashes', () => {
    const legacy = require('crypto').createHash('sha256').update('notary123').digest('hex');
    for (const bad of [legacy, '', 'scrypt$', 'scrypt$1$1$1$a$b', 'bcrypt$x$y', 'scrypt$16384$8$1$!!!$???']) {
      expect(verifyPassword('notary123', bad)).toBe(false);
    }
  });
});

describe('notary accounts store', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    resetNotaryAccountsCache();
  });
  const accountsFile = (accounts: any) => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'acc-')), 'accounts.json');
    fs.writeFileSync(f, JSON.stringify(accounts));
    return f;
  };
  const one = (over: any = {}) => ({
    id: 'n1', username: 'real', passwordHash: hashPassword('a-long-real-password'), name: 'Real Notary',
    did: 'did:notary:real', address: '0x70997970C51812dc3A010C7d01b50e0d17dc79C8', caProvider: 'VNPT-CA', ...over,
  });

  it('loads accounts from a file and verifies their hashed password', () => {
    process.env.NOTARY_ACCOUNTS_FILE = accountsFile([one()]);
    const [a] = getNotaryAccounts();
    expect(a.username).toBe('real');
    expect(verifyPassword('a-long-real-password', a.passwordHash)).toBe(true);
  });

  it('rejects an accounts file with a legacy plain hash, missing fields, or duplicates', () => {
    for (const bad of [[one({ passwordHash: 'abcdef' })], [one({ did: undefined })], [one(), one()], []]) {
      resetNotaryAccountsCache();
      process.env.NOTARY_ACCOUNTS_FILE = accountsFile(bad);
      expect(() => getNotaryAccounts()).toThrow();
    }
  });

  it('has demo accounts only outside production', () => {
    delete process.env.NOTARY_ACCOUNTS_FILE;
    process.env.NODE_ENV = 'development';
    expect(getNotaryAccounts().map((a) => a.username)).toEqual(['notary1', 'notary2']);
    resetNotaryAccountsCache();
    process.env.NODE_ENV = 'production';
    expect(() => getNotaryAccounts()).toThrow('NOTARY_ACCOUNTS_FILE is required in production');
  });
});
