import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AdminGuard } from '../auth/admin.guard';
import { CourtRevokeDto } from '../cases/dto/case.dto';
import { CaseService } from '../cases/case.service';
import { AdminService } from './admin.service';
import { ActiveDto, NotaryWalletDto, RevokeDto } from './admin.dto';

/** System administration. Every route needs an administrator token; a notary token is refused. */
@Controller('admin')
@UseGuards(ThrottlerGuard, AdminGuard)
@Throttle({ default: { limit: 60, ttl: 60_000 } })
export class AdminController {
  constructor(private readonly admin: AdminService, private readonly cases: CaseService) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('notaries')
  notaries() {
    return this.admin.notaries();
  }

  /** Give a wallet the notary role on the contract */
  @Post('notaries')
  @HttpCode(HttpStatus.CREATED)
  addNotary(@Body() body: NotaryWalletDto, @Req() req: any) {
    return this.admin.addNotary(body.address, req.admin);
  }

  /** Take the notary role from a wallet */
  @Post('notaries/remove')
  @HttpCode(HttpStatus.OK)
  removeNotary(@Body() body: NotaryWalletDto, @Req() req: any) {
    return this.admin.removeNotary(body.address, req.admin);
  }

  @Get('profiles')
  profiles() {
    return this.admin.profileList();
  }

  /** Stop or resume opening new cases of one transaction type; cases already open are not affected */
  @Post('profiles/:id/active')
  @HttpCode(HttpStatus.OK)
  setProfileActive(@Param('id') id: string, @Body() body: ActiveDto, @Req() req: any) {
    return this.admin.setProfileActive(id, body.active, req.admin);
  }

  /** Emergency stop for new work (revocation stays possible) */
  @Post('system/pause')
  @HttpCode(HttpStatus.OK)
  pause(@Req() req: any) {
    return this.admin.setPaused(true, req.admin);
  }

  @Post('system/unpause')
  @HttpCode(HttpStatus.OK)
  unpause(@Req() req: any) {
    return this.admin.setPaused(false, req.admin);
  }

  @Get('certificates')
  certificates() {
    return this.admin.certificates();
  }

  /** Revoke a certificate in force, with the reason */
  @Post('certificates/:id/revoke')
  @HttpCode(HttpStatus.OK)
  revoke(@Param('id') id: string, @Body() body: RevokeDto, @Req() req: any) {
    return this.admin.revoke(id, body.reason, req.admin);
  }

  /** Revoke on a court decision */
  @Post('certificates/:id/court-revoke')
  @HttpCode(HttpStatus.OK)
  courtRevoke(@Param('id') id: string, @Body() body: CourtRevokeDto, @Req() req: any) {
    return this.admin.courtRevoke(id, body.courtDecision, body.reason, req.admin);
  }

  /** The certificate was ended here but the chain still holds it as valid: tell the chain again */
  @Post('certificates/:id/retry-chain')
  @HttpCode(HttpStatus.OK)
  retryChain(@Param('id') id: string, @Req() req: any) {
    return this.admin.retryChain(id, req.admin);
  }
}
