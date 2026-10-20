import { Controller, Post, Body, Get, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { NotarizationService } from './notarization.service';

@Controller('notarization')
export class NotarizationController {
  constructor(private readonly notarizationService: NotarizationService) {}

  @Post('initiate')
  @HttpCode(HttpStatus.CREATED)
  async initiate(@Body() body: any) {
    return this.notarizationService.initiateRequest(body);
  }

  @Post(':id/video-session')
  @HttpCode(HttpStatus.OK)
  async recordVideo(
    @Param('id') id: string,
    @Body() body: { roomId?: string; videoSessionHash?: string },
  ) {
    return this.notarizationService.recordVideoSession(id, body.roomId, body.videoSessionHash);
  }

  @Post(':id/sign')
  @HttpCode(HttpStatus.OK)
  async sign(@Param('id') id: string, @Body() body: any) {
    return this.notarizationService.submitSignature(id, body);
  }

  @Post(':id/mint')
  @HttpCode(HttpStatus.OK)
  async mint(@Param('id') id: string, @Body() body: { ipfsCid?: string }) {
    return this.notarizationService.mintNotarization(id, body.ipfsCid);
  }

  @Get('list')
  async list() {
    return this.notarizationService.listRequests();
  }

  @Get('verify/:tokenId')
  async verifyByToken(@Param('tokenId') tokenId: string) {
    return this.notarizationService.verifyByTokenId(tokenId);
  }

  @Get('verify/hash/:docHash')
  async verifyByHash(@Param('docHash') docHash: string) {
    return this.notarizationService.verifyByDocHash(docHash);
  }

  @Get(':id')
  async get(@Param('id') id: string) {
    return this.notarizationService.getRequest(id);
  }
}
