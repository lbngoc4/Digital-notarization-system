import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

/** Allows a request only when it carries a valid ADMIN token. A notary token is refused (403): roles do not mix. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header: string = req.headers['authorization'] || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const admin = token ? this.auth.verifyAdminToken(token) : null;
    if (admin) {
      req.admin = admin;
      return true;
    }
    if (token && this.auth.verifyNotaryToken(token)) throw new ForbiddenException('Administrator rights are required.');
    throw new UnauthorizedException('Administrator sign-in required.');
  }
}
