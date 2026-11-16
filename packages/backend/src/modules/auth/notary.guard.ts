import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

/** Allows a request only when it carries a valid notary access token (Authorization: Bearer <token>). */
@Injectable()
export class NotaryGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const notary = token ? this.auth.verifyNotaryToken(token) : null;
    if (!notary) throw new UnauthorizedException('Notary sign-in required.');
    req.notary = notary;
    return true;
  }
}
