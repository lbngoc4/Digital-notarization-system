import { Controller, Post, Body, Get, Param, HttpCode, HttpStatus, NotFoundException } from '@nestjs/common';
import { SessionService } from './session.service';

@Controller('session')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Post('create')
  @HttpCode(HttpStatus.CREATED)
  async createSession(@Body() body: { roomId: string; requestId: string }) {
    return this.sessionService.createSession(body.roomId, body.requestId);
  }

  @Post('seal')
  @HttpCode(HttpStatus.OK)
  async sealSession(@Body() body: { roomId: string }) {
    try {
      return await this.sessionService.sealSession(body.roomId);
    } catch (e: any) {
      throw new NotFoundException(e.message);
    }
  }

  @Get(':roomId')
  async getSession(@Param('roomId') roomId: string) {
    const session = await this.sessionService.getSession(roomId);
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    return session;
  }
}
