import { randomBytes } from 'crypto';

/** Hardhat's publicly known dev account #0. Fine on a local chain, catastrophic anywhere else. */
export const HARDHAT_DEV_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

/** Secrets that appeared in earlier versions of this repository (public, so never acceptable). */
const KNOWN_WEAK_SECRETS = new Set([
  'bneid-notarization-secret-2024',
  'bneid-secret-2024',
  'secret',
  'changeme',
  'test-secret',
]);

type Env = Record<string, string | undefined>;

export const isProduction = (env: Env = process.env) => env.NODE_ENV === 'production';

/** Random per process: development tokens simply stop working after a restart instead of using a known secret. */
let devSecret: string | undefined;
export const developmentSecret = () => (devSecret ??= randomBytes(32).toString('hex'));

/**
 * Origins allowed to call the API from a browser (CORS, both HTTP and WebSocket).
 * Production must list them explicitly; development defaults to the local frontend only.
 */
export function allowedOrigins(env: Env = process.env): string[] {
  const raw = env.CORS_ORIGINS || env.FRONTEND_URL || (isProduction(env) ? '' : 'http://localhost:3002,http://127.0.0.1:3002');
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter((o) => o && o !== '*');
}

export interface SecurityReport {
  errors: string[];
  warnings: string[];
}

/**
 * Startup check. In production every secret must be provided explicitly and must not be one of the values that
 * ever shipped in this repository; the process refuses to start otherwise. In development the same problems are
 * reported as warnings so a fresh checkout still runs.
 */
export function checkSecurity(env: Env = process.env, fileExists: (p: string) => boolean = () => true): SecurityReport {
  const prod = isProduction(env);
  const problems: string[] = [];
  const devNotes: string[] = [];
  const need = (cond: boolean, msg: string, devMsg?: string) => {
    if (cond) return;
    problems.push(msg);
    if (devMsg) devNotes.push(devMsg);
  };

  const jwt = env.JWT_SECRET || '';
  need(jwt.length >= 32, 'JWT_SECRET must be set to a random value of at least 32 characters', 'JWT_SECRET not set: using a random per-process secret (tokens reset on restart)');
  need(!KNOWN_WEAK_SECRETS.has(jwt), 'JWT_SECRET is a value that was published in this repository', 'JWT_SECRET in your .env is a PUBLISHED value: anyone can forge tokens. Delete that line (development then uses a random secret)');

  const pk = env.PRIVATE_KEY || '';
  need(/^0x[0-9a-fA-F]{64}$/.test(pk), 'PRIVATE_KEY (the relayer wallet) must be set to a 0x-prefixed 32-byte key', 'PRIVATE_KEY not set: using the public Hardhat dev key (local chain only)');
  need(pk.toLowerCase() !== HARDHAT_DEV_KEY, 'PRIVATE_KEY is the publicly known Hardhat key', 'PRIVATE_KEY is the public Hardhat key: fine for a local chain, never for a real one');

  need(allowedOrigins(env).length > 0, 'FRONTEND_URL or CORS_ORIGINS must list the allowed browser origins ("*" is not accepted)');

  need(!!env.NOTARY_ACCOUNTS_FILE && fileExists(env.NOTARY_ACCOUNTS_FILE), 'NOTARY_ACCOUNTS_FILE must point to the notary accounts JSON (hashed passwords)', 'NOTARY_ACCOUNTS_FILE not set: using built-in demo notary accounts');
  need(!!env.CA_STORE_PATH, 'CA_STORE_PATH must point to the provisioned CA key store', 'CA_STORE_PATH not set: a simulated CA store is generated in the working directory');
  need(/^[0-9a-fA-F]{64}$/.test(env.STORAGE_MASTER_KEY || ''), 'STORAGE_MASTER_KEY must be 64 hex characters: it protects every stored document and recording', 'STORAGE_MASTER_KEY not set: a development key is generated next to the stored data');
  need(env.OFFLINE_MODE !== 'true', 'OFFLINE_MODE=true must not be used in production (no real certificates would be issued)');
  need(!!env.HARDHAT_RPC_URL, 'HARDHAT_RPC_URL must point at the chain RPC endpoint');

  return prod ? { errors: problems, warnings: [] } : { errors: [], warnings: devNotes };
}
