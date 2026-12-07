import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { NotaryGuard } from '../auth/notary.guard';
import { CertificationService } from './certification.service';
import { CertifyCopyDto, CertifySignatureDto, SIGNATURE_ALLOWED, SIGNATURE_BLOCKED } from './certification.dto';

@Controller('certifications')
@UseGuards(ThrottlerGuard)
export class CertificationController {
  constructor(private readonly certs: CertificationService) {}

  /** What a signature may be certified for, and what must be notarized instead (public) */
  @Get('rules')
  rules() {
    return { signatureAllowed: SIGNATURE_ALLOWED, signatureBlocked: SIGNATURE_BLOCKED };
  }

  /** Public check of a certification by its number, with its on-chain anchor */
  @Get('verify/:number')
  verify(@Param('number') number: string) {
    return this.certs.verify(number);
  }

  @Get()
  @UseGuards(NotaryGuard)
  list() {
    return this.certs.list();
  }

  @Post('copy')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.CREATED)
  copy(@Body() body: CertifyCopyDto, @Req() req: any) {
    return this.certs.certifyCopy(body, req.notary);
  }

  @Post('signature')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.CREATED)
  signature(@Body() body: CertifySignatureDto, @Req() req: any) {
    return this.certs.certifySignature(body, req.notary);
  }

  /** Anchor all pending certifications as one batch */
  @Post('anchor')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  anchor(@Req() req: any) {
    return this.certs.anchorPending(req.notary);
  }
}
