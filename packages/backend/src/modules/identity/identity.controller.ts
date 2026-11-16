import { Controller, Post, Body, HttpCode, HttpStatus, Get, Query } from '@nestjs/common';
import { IdentityService } from './identity.service';
import { VerifyVCDto } from './dto/verify-vc.dto';

@Controller('identity')
export class IdentityController {
  constructor(private readonly identityService: IdentityService) {}

  @Post('verify-vc')
  @HttpCode(HttpStatus.OK)
  async verifyVC(@Body() verifyVCDto: VerifyVCDto) {
    return this.identityService.verifyVC(verifyVCDto.credential);
  }
}
