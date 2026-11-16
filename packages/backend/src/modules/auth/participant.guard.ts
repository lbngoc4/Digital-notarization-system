import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

/**
 * Accepts a notary token OR a citizen token. Sets `req.notary` or `req.citizen`; whether the caller may see a
 * particular request is decided by the handler (a citizen only ever sees their own request).
 */
@Injectable()
export class ParticipantGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const notary = token ? this.auth.verifyNotaryToken(token) : null;
    if (notary) {
      req.notary = notary;
      return true;
    }
    const citizen = token ? this.auth.verifyCitizenToken(token) : null;
    if (citizen) {
      req.citizen = citizen;
      return true;
    }
    throw new UnauthorizedException('Sign-in required.');
  }
}
