import { Controller, Post, Body, Get, Param, Query, HttpCode, HttpStatus, Req, Res, UseGuards, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { InitiateRequestDto } from './dto/initiate-request.dto';
import { ParticipantGuard } from '../auth/participant.guard';
import { CERTIFICATE_NUMBER_RE, NotarizationService } from './notarization.service';
import { NotaryGuard } from '../auth/notary.guard';
import { CaseService } from '../cases/case.service';
import { NotFoundException } from '@nestjs/common';

@Controller('notarization')
@UseGuards(ThrottlerGuard)
export class NotarizationController {
  constructor(
    private readonly notarizationService: NotarizationService,
    private readonly caseService: CaseService,
  ) {}

  // Public entry point, but the body is validated against a DTO and the caller must prove control of the wallet
  @Post('initiate')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  async initiate(@Body() body: InitiateRequestDto) {
    return this.notarizationService.initiateRequest(body);
  }

  // The next three steps can only be performed by a signed-in notary
  @Post(':id/video-session')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  async recordVideo(@Param('id') id: string, @Req() req: any) {
    // Evidence comes from the server's own session ledger; the body is ignored on purpose
    return this.notarizationService.recordVideoSession(id, req.notary);
  }

  @Post(':id/sign')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  async sign(@Param('id') id: string, @Req() req: any) {
    // Who signs comes from the verified token; the signature is made with that notary's CA-issued certificate
    return this.notarizationService.submitSignature(id, req.notary);
  }

  @Post(':id/mint')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  async mint(@Param('id') id: string) {
    return this.notarizationService.mintNotarization(id);
  }

  // The citizen (own request) or a notary uploads the document; it is encrypted before it is stored
  @Post(':id/document')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseGuards(ParticipantGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024, files: 1 } }))
  @HttpCode(HttpStatus.CREATED)
  async uploadDocument(@Param('id') id: string, @UploadedFile() file: any, @Req() req: any) {
    return this.notarizationService.storeDocument(id, file, { notary: req.notary, citizen: req.citizen });
  }

  @Get(':id/document')
  @UseGuards(ParticipantGuard)
  async downloadDocument(@Param('id') id: string, @Req() req: any, @Res() res: any) {
    const bytes = await this.notarizationService.readDocument(id, { notary: req.notary, citizen: req.citizen });
    // Never let the browser interpret the bytes as a page
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="document"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    res.send(bytes);
  }

  // Compare the database with the chain. Read-only unless ?repair=true
  @Post('reconcile')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  async reconcile(@Query('repair') repair?: string) {
    return this.notarizationService.reconcile(repair === 'true');
  }

  @Get('list')
  @UseGuards(NotaryGuard)
  async list() {
    return this.notarizationService.listRequests();
  }

  @Get('verify/:tokenId')
  async verifyByToken(@Param('tokenId') tokenId: string) {
    try {
      return await this.notarizationService.verifyByTokenId(tokenId);
    } catch (err) {
      // A certificate number can also belong to a multi-party case
      if (err instanceof NotFoundException && CERTIFICATE_NUMBER_RE.test(tokenId)) return this.caseService.verify(tokenId);
      throw err;
    }
  }

  @Get('verify/hash/:docHash')
  async verifyByHash(@Param('docHash') docHash: string) {
    return this.notarizationService.verifyByDocHash(docHash);
  }

  // Notary, or the citizen who created the request
  @Get('room/:roomId')
  @UseGuards(ParticipantGuard)
  async getByRoom(@Param('roomId') roomId: string, @Req() req: any) {
    return this.notarizationService.getRequestByRoom(roomId, { notary: req.notary, citizen: req.citizen });
  }

  @Get(':id')
  @UseGuards(ParticipantGuard)
  async get(@Param('id') id: string, @Req() req: any) {
    return this.notarizationService.getRequest(id, { notary: req.notary, citizen: req.citizen });
  }
}
