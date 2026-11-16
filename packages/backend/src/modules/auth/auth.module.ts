import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CitizenAuthService } from './citizen-auth.service';
import { NotaryGuard } from './notary.guard';
import { ParticipantGuard } from './participant.guard';

@Module({
  controllers: [AuthController],
  providers: [AuthService, CitizenAuthService, NotaryGuard, ParticipantGuard],
  exports: [AuthService, CitizenAuthService, NotaryGuard, ParticipantGuard],
})
export class AuthModule {}
