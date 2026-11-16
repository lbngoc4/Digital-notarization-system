import { Controller, Get, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { SessionService } from './session.service';
import { NotaryGuard } from '../auth/notary.guard';

/**
 * Read-only. Sessions are created by authenticated signaling joins, recordings arrive over the authenticated
 * socket, and sealing happens only inside the notary's `video-session` step. There is no way to create or
 * seal a session over plain HTTP.
 */
@Controller('session')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Get(':roomId/evidence')
  @UseGuards(NotaryGuard)
  async evidence(@Param('roomId') roomId: string) {
    const evidence = await this.sessionService.getEvidence(roomId);
    if (!evidence) throw new NotFoundException('No sealed session for this room');
    return evidence;
  }
}
