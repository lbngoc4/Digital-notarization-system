import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';
import { DUMMY_HASH, NotaryAccount, getAdminAccounts, getNotaryAccounts, verifyPassword } from './notary-accounts';

export interface NotaryProfile {
  id: string;
  username: string;
  name: string;
  did: string;
  address: string;
  caProvider: string;
  role: 'notary' | 'admin';
}

const TOKEN_TTL_SECONDS = 8 * 60 * 60; // one working day
const CITIZEN_TOKEN_TTL_SECONDS = 12 * 60 * 60;

export interface CitizenClaims {
  requestId: string;
  address: string;
  roomId: string;
}
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MS = 5 * 60 * 1000;

@Injectable()
export class AuthService {
  private failures = new Map<string, { count: number; lockedUntil: number }>();

  constructor(private readonly config: ConfigService) {}

  private get secret(): string {
    const secret = this.config.get<string>('jwtSecret');
    if (!secret) throw new Error('JWT secret is not configured');
    return secret;
  }

  private toProfile(a: NotaryAccount): NotaryProfile {
    return { id: a.id, username: a.username, name: a.name, did: a.did, address: a.address, caProvider: a.caProvider, role: a.role === 'admin' ? 'admin' : 'notary' };
  }

  async loginNotary(username: string, password: string) {
    const key = (username || '').trim().toLowerCase();
    const state = this.failures.get(key);
    if (state && state.lockedUntil > Date.now()) {
      throw new HttpException('Too many failed attempts. Please try again in a few minutes.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const account = [...getNotaryAccounts(), ...getAdminAccounts()].find((a) => a.username === key);
    // Always run a full scrypt verification (against a dummy hash for unknown users) so timing does not reveal usernames
    const ok = verifyPassword(password || '', account ? account.passwordHash : DUMMY_HASH) && !!account;

    if (!ok) {
      const count = (state?.count ?? 0) + 1;
      this.failures.set(key, { count, lockedUntil: count >= MAX_FAILED_ATTEMPTS ? Date.now() + LOCK_MS : 0 });
      throw new UnauthorizedException('Incorrect username or password.');
    }

    this.failures.delete(key);
    const notary = this.toProfile(account!);
    const accessToken = jwt.sign({ ...notary, sub: notary.id }, this.secret, { expiresIn: TOKEN_TTL_SECONDS });
    return { accessToken, expiresIn: TOKEN_TTL_SECONDS, notary };
  }

  /** Returns the notary profile for a valid token, or null. */
  verifyNotaryToken(token: string): NotaryProfile | null {
    try {
      const p = jwt.verify(token, this.secret) as any;
      if (p.role !== 'notary') return null;
      // Re-read the account so a removed notary loses access immediately
      const account = getNotaryAccounts().find((a) => a.id === p.sub);
      return account ? this.toProfile(account) : null;
    } catch {
      return null;
    }
  }

  /** Returns the administrator profile for a valid admin token, or null. A notary token never passes. */
  verifyAdminToken(token: string): NotaryProfile | null {
    try {
      const p = jwt.verify(token, this.secret) as any;
      if (p.role !== 'admin') return null;
      const account = getAdminAccounts().find((a) => a.id === p.sub);
      return account ? this.toProfile(account) : null;
    } catch {
      return null;
    }
  }

  /** Token handed to the citizen who created a request. It only grants access to that one request and its room. */
  issueCitizenToken(claims: CitizenClaims): string {
    return jwt.sign({ sub: claims.requestId, role: 'citizen', address: claims.address, roomId: claims.roomId }, this.secret, {
      expiresIn: CITIZEN_TOKEN_TTL_SECONDS,
    });
  }

  verifyCitizenToken(token: string): CitizenClaims | null {
    try {
      const p = jwt.verify(token, this.secret) as any;
      if (p.role !== 'citizen' || !p.sub || !p.roomId) return null;
      return { requestId: p.sub, address: p.address, roomId: p.roomId };
    } catch {
      return null;
    }
  }
}
