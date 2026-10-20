import { Controller, Post, Body, HttpCode, HttpStatus, Get, Query } from '@nestjs/common';
import { IdentityService } from './identity.service';
import { VerifyVCDto, GenerateProofDto } from './dto/verify-vc.dto';

@Controller('identity')
export class IdentityController {
  constructor(private readonly identityService: IdentityService) {}

  @Post('verify-vc')
  @HttpCode(HttpStatus.OK)
  async verifyVC(@Body() verifyVCDto: VerifyVCDto) {
    return this.identityService.verifyVC(verifyVCDto.credential);
  }

  @Post('generate-proof')
  @HttpCode(HttpStatus.OK)
  async generateProof(@Body() generateProofDto: GenerateProofDto) {
    // In a real scenario, we might extract birthYear from the token/VC
    // Here we just use a mock birth year or extract from token if available
    return this.identityService.generateZKPProof(generateProofDto.citizenId, 1990);
  }

  @Post('fetch-vc')
  @HttpCode(HttpStatus.OK)
  async fetchVC(@Body('accessToken') accessToken: string) {
    return this.identityService.fetchCitizenVC(accessToken);
  }
}
