import { HttpException, UnauthorizedException } from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { AuthService } from './auth.service';

const SECRET = 'test-secret';
const config = { get: (k: string) => (k === 'jwtSecret' ? SECRET : undefined) } as any;

describe('AuthService (notary login)', () => {
  let service: AuthService;
  beforeEach(() => {
    service = new AuthService(config);
  });

  it('logs a notary in and returns a verifiable token', async () => {
    const res = await service.loginNotary('notary1', 'notary123');
    expect(res.notary.username).toBe('notary1');
    expect(res.accessToken).toBeTruthy();
    expect(service.verifyNotaryToken(res.accessToken)?.id).toBe('notary-1');
  });

  it('is case-insensitive on the username', async () => {
    await expect(service.loginNotary(' Notary2 ', 'notary123')).resolves.toBeDefined();
  });

  it('rejects a wrong password and an unknown user with the same message', async () => {
    const wrongPass = await service.loginNotary('notary1', 'nope').catch((e) => e);
    const unknown = await service.loginNotary('nobody', 'notary123').catch((e) => e);
    expect(wrongPass).toBeInstanceOf(UnauthorizedException);
    expect(unknown).toBeInstanceOf(UnauthorizedException);
    expect(wrongPass.message).toBe(unknown.message);
  });

  it('locks the account for a while after 5 failed attempts, even with the right password', async () => {
    for (let i = 0; i < 5; i++) await service.loginNotary('notary1', 'bad').catch(() => {});
    const err = await service.loginNotary('notary1', 'notary123').catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect(err.getStatus()).toBe(429);
  });

  it('rejects tokens that are forged, expired, wrong-role or for a removed account', () => {
    expect(service.verifyNotaryToken('garbage')).toBeNull();
    expect(service.verifyNotaryToken(jwt.sign({ sub: 'notary-1', role: 'notary' }, 'other-secret'))).toBeNull();
    expect(service.verifyNotaryToken(jwt.sign({ sub: 'notary-1', role: 'notary' }, SECRET, { expiresIn: -10 }))).toBeNull();
    expect(service.verifyNotaryToken(jwt.sign({ sub: 'notary-1', role: 'citizen' }, SECRET))).toBeNull();
    expect(service.verifyNotaryToken(jwt.sign({ sub: 'notary-99', role: 'notary' }, SECRET))).toBeNull();
    expect(service.verifyNotaryToken(jwt.sign({ sub: 'notary-1', role: 'notary' }, SECRET))?.id).toBe('notary-1');
  });

  it('an administrator signs in with the admin role; roles never mix', async () => {
    const res = await service.loginNotary('admin1', 'admin123');
    expect(res.notary.role).toBe('admin');
    expect(service.verifyAdminToken(res.accessToken)?.id).toBe('admin-1');
    expect(service.verifyNotaryToken(res.accessToken)).toBeNull();
    const n = await service.loginNotary('notary1', 'notary123');
    expect(n.notary.role).toBe('notary');
    expect(service.verifyAdminToken(n.accessToken)).toBeNull();
    expect(service.verifyAdminToken(jwt.sign({ sub: 'notary-1', role: 'admin' }, SECRET))).toBeNull();
  });
});
