import { randomBytes } from 'crypto';

const prod = process.env.NODE_ENV === 'production';

/**
 * This service is a MOCK identity provider (fixed demo OTP, demo citizens). It must never run as the real thing,
 * so it refuses to start in production unless that is explicitly acknowledged.
 */
if (prod && process.env.ALLOW_MOCK_ISSUER !== 'true') {
  console.error('Refusing to start: the mock BNeID issuer is not for production (set ALLOW_MOCK_ISSUER=true to override).');
  process.exit(1);
}

/** Signs the short-lived citizen access tokens. Random per process unless configured; never a published value. */
export const JWT_SECRET: string = process.env.ISSUER_JWT_SECRET || randomBytes(32).toString('hex');
if (prod && !process.env.ISSUER_JWT_SECRET) {
  console.error('Refusing to start: ISSUER_JWT_SECRET must be set.');
  process.exit(1);
}

/** The demo OTP accepted for every citizen. */
export const DEMO_OTP: string = process.env.DEMO_OTP || '123456';

/** Browser origins allowed to call the issuer (CORS). Never "*". */
export const ALLOWED_ORIGINS: string[] = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || 'http://localhost:3002,http://127.0.0.1:3002')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter((o) => o && o !== '*');

/** Failed-login limiter: after MAX failures for a citizen+IP the login is refused for WINDOW_MS. */
const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; first: number }>();

export function loginBlocked(key: string, now = Date.now()): boolean {
  const f = failures.get(key);
  if (!f) return false;
  if (now - f.first > WINDOW_MS) {
    failures.delete(key);
    return false;
  }
  return f.count >= MAX_FAILURES;
}
export function recordLoginFailure(key: string, now = Date.now()) {
  const f = failures.get(key);
  if (!f || now - f.first > WINDOW_MS) failures.set(key, { count: 1, first: now });
  else f.count++;
}
export function clearLoginFailures(key: string) {
  failures.delete(key);
}
