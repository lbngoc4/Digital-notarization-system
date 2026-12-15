import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CitizenAuthService } from './citizen-auth.service';
import { ChallengeDto } from './dto/challenge.dto';
import { AuthService } from './auth.service';
import { AdminGuard } from './admin.guard';
import { NotaryGuard } from './notary.guard';

@Controller('auth')
@UseGuards(ThrottlerGuard)
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly citizenAuth: CitizenAuthService) {}

  /**
   * Step 1 of a request: get a single-use challenge to sign with the wallet (EIP-712).
   * Binds the wallet, the DID and the document hash together.
   */
  @Post('citizen/challenge')
  @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  challenge(@Body() body: ChallengeDto) {
    return this.citizenAuth.createChallenge(body);
  }

  @Post('notary/login')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  login(@Body() body: { username?: string; password?: string }) {
    return this.auth.loginNotary(body?.username ?? '', body?.password ?? '');
  }

  /** Lets the admin console check that a stored admin token is still valid. */
  @Get('admin/me')
  @UseGuards(AdminGuard)
  adminMe(@Req() req: any) {
    return { admin: req.admin };
  }

  /** Lets the frontend check that a stored token is still valid. */
  @Get('notary/me')
  @UseGuards(NotaryGuard)
  me(@Req() req: any) {
    return { notary: req.notary };
  }
}
