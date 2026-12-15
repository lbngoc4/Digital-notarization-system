import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AdminGuard } from '../auth/admin.guard';
import { NotaryGuard } from '../auth/notary.guard';
import { ParticipantGuard } from '../auth/participant.guard';
import { CaseService } from './case.service';
import { AttestDto, ComplaintDto, CopyDto, CorrectionDto, CourtRevokeDto, ConfirmNoticeDto, CreateCaseDto, ResolveComplaintDto, JoinCaseDto, PartySignatureDto, RejectCaseDto } from './dto/case.dto';

const actorOf = (req: any) => ({ notary: req.notary, citizen: req.citizen });

/**
 * Multi-party cases. A case runs under a profile (the kind of transaction). Route order matters: the fixed
 * paths come before the ones with an :id.
 */
@Controller('cases')
@UseGuards(ThrottlerGuard)
export class CaseController {
  constructor(private readonly cases: CaseService) {}

  /** The transaction types this service can run and the rules of each (public) */
  @Get('profiles')
  profiles() {
    return this.cases.listProfiles();
  }

  /** Public verification of a case certificate by its number */
  @Get('verify/:certificateNumber')
  verify(@Param('certificateNumber') n: string) {
    return this.cases.verify(n);
  }

  /** The public notice of a case (no names): what it is about, when it ends, whether it is confirmed, complaints open */
  @Get(':id/notice')
  notice(@Param('id') id: string) {
    return this.cases.publicNotice(id);
  }

  /** Anyone may object during the notice (an heir who was left out, for example). An open complaint holds the case. */
  @Post(':id/notice/complaints')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  complain(@Param('id') id: string, @Body() body: ComplaintDto) {
    return this.cases.complain(id, body.text, body.contact);
  }

  /** The SIMULATED commune confirms the notice was posted. Needs the commune key (header x-commune-key). */
  @Post(':id/notice/confirm')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(HttpStatus.OK)
  confirmNotice(@Param('id') id: string, @Body() body: ConfirmNoticeDto, @Req() req: any) {
    return this.cases.confirmNotice(id, String(req.headers['x-commune-key'] ?? ''), body.location);
  }

  @Get('list')
  @UseGuards(NotaryGuard)
  list() {
    return this.cases.list();
  }

  @Get('room/:roomId')
  @UseGuards(ParticipantGuard)
  byRoom(@Param('roomId') roomId: string, @Req() req: any) {
    return this.cases.getByRoom(roomId, actorOf(req));
  }

  // Public entry point: the body is validated and the caller must prove control of the wallet
  @Post()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  create(@Body() body: CreateCaseDto) {
    return this.cases.createCase(body);
  }

  /** What an invited person needs to take their seat (public, minimal) */
  @Get(':id/invitation')
  invitation(@Param('id') id: string) {
    return this.cases.invitation(id);
  }

  @Post(':id/join')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(HttpStatus.CREATED)
  join(@Param('id') id: string, @Body() body: JoinCaseDto) {
    return this.cases.joinCase(id, body);
  }

  // ---- notary steps -------------------------------------------------------------------------

  @Post(':id/video-session')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  video(@Param('id') id: string, @Req() req: any) {
    return this.cases.recordVideoSession(id, req.notary);
  }

  @Post(':id/sign')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  sign(@Param('id') id: string, @Req() req: any) {
    return this.cases.submitSignature(id, req.notary);
  }

  @Post(':id/mint')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  mint(@Param('id') id: string, @Req() req: any) {
    return this.cases.mintNotarization(id, req.notary);
  }

  /** Refuse to notarize, with the reason (Điều 42(2) Luật CC) */
  @Post(':id/reject')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  reject(@Param('id') id: string, @Body() body: RejectCaseDto, @Req() req: any) {
    return this.cases.reject(id, body.reason, req.notary);
  }

  /** Ask the (simulated) registry about the asset again and keep the answer */
  @Post(':id/checks')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  runChecks(@Param('id') id: string, @Req() req: any) {
    return this.cases.runChecks(id, req.notary);
  }

  /** Decide a complaint: dismissed (the notice goes on) or upheld (the case is refused) */
  @Post(':id/notice/complaints/:complaintId/resolve')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  resolveComplaint(@Param('id') id: string, @Param('complaintId') cid: string, @Body() body: ResolveComplaintDto, @Req() req: any) {
    return this.cases.resolveComplaint(id, cid, body.outcome, body.note, req.notary);
  }

  /** Put right a technical error on an issued certificate (never the substance); shown with the certificate */
  @Post(':id/corrections')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.CREATED)
  correct(@Param('id') id: string, @Body() body: CorrectionDto, @Req() req: any) {
    return this.cases.addCorrection(id, body.text, req.notary);
  }

  /** Revoke an issued certificate on a court decision (the decision is recorded and shown). Administrator only. */
  @Post(':id/court-revoke')
  @UseGuards(AdminGuard)
  @HttpCode(HttpStatus.OK)
  courtRevoke(@Param('id') id: string, @Body() body: CourtRevokeDto, @Req() req: any) {
    return this.cases.courtRevoke(id, body.courtDecision, body.reason, req.admin);
  }

  /** A certified copy of the notarized document: for a party, or for the notary with a reason; only while valid */
  @Post(':id/copies')
  @UseGuards(ParticipantGuard)
  @HttpCode(HttpStatus.CREATED)
  copy(@Param('id') id: string, @Body() body: CopyDto, @Req() req: any) {
    return this.cases.issueCopy(id, actorOf(req), body.reason);
  }

  /** The notary states that the person has capacity / acts freely. A "no" refuses the case (Điều 42(2) Luật CC). */
  @Post(':id/attest')
  @UseGuards(NotaryGuard)
  @HttpCode(HttpStatus.OK)
  attest(@Param('id') id: string, @Body() body: AttestDto, @Req() req: any) {
    return this.cases.attest(id, body.kind, body.passed, body.note, req.notary);
  }

  // ---- party steps --------------------------------------------------------------------------

  /** The exact message the calling party signs with their wallet, and whether it is their turn */
  @Get(':id/signing')
  @UseGuards(ParticipantGuard)
  signing(@Param('id') id: string, @Req() req: any) {
    return this.cases.signingInfo(id, actorOf(req));
  }

  @Post(':id/signatures')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseGuards(ParticipantGuard)
  @HttpCode(HttpStatus.CREATED)
  submitSignature(@Param('id') id: string, @Body() body: PartySignatureDto, @Req() req: any) {
    return this.cases.submitPartySignature(id, body.signature, actorOf(req), body.pagesSignature);
  }

  // ---- the document and the record --------------------------------------------------------------

  @Post(':id/document')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseGuards(ParticipantGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 25 * 1024 * 1024, files: 1 } }))
  @HttpCode(HttpStatus.CREATED)
  upload(@Param('id') id: string, @UploadedFile() file: any, @Req() req: any) {
    return this.cases.storeDocument(id, file, actorOf(req));
  }

  @Get(':id/document')
  @UseGuards(ParticipantGuard)
  async download(@Param('id') id: string, @Req() req: any, @Res() res: any) {
    const bytes = await this.cases.readDocument(id, actorOf(req));
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="document"',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    });
    res.send(bytes);
  }

  /** The photo of the party at the moment of signing (JPEG or PNG, up to 3 MB) */
  @Post(':id/evidence')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseGuards(ParticipantGuard)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 4 * 1024 * 1024, files: 1 } }))
  @HttpCode(HttpStatus.CREATED)
  addPhoto(@Param('id') id: string, @UploadedFile() file: any, @Req() req: any) {
    return this.cases.addSigningPhoto(id, file, actorOf(req));
  }

  @Get(':id/evidence/:position')
  @UseGuards(ParticipantGuard)
  async photo(@Param('id') id: string, @Param('position') position: string, @Req() req: any, @Res() res: any) {
    const { bytes, mime } = await this.cases.readSigningPhoto(id, Number(position), actorOf(req));
    res.set({ 'Content-Type': mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline' });
    res.send(bytes);
  }

  @Get(':id/checks')
  @UseGuards(ParticipantGuard)
  checks(@Param('id') id: string, @Req() req: any) {
    return this.cases.checksOf(id, actorOf(req));
  }

  @Get(':id/events')
  @UseGuards(ParticipantGuard)
  events(@Param('id') id: string, @Req() req: any) {
    return this.cases.eventsOf(id, actorOf(req));
  }

  @Get(':id')
  @UseGuards(ParticipantGuard)
  get(@Param('id') id: string, @Req() req: any) {
    return this.cases.getCase(id, actorOf(req));
  }
}
