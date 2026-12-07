import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SignalingGateway } from './signaling.gateway';
import { NotarizationRequestEntity } from '../../entities/notarization-request.entity';
import { CasePartyEntity } from '../../entities/case.entity';
import { SessionModule } from '../session/session.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [TypeOrmModule.forFeature([NotarizationRequestEntity, CasePartyEntity]), SessionModule, AuthModule],
  providers: [SignalingGateway],
  exports: [SignalingGateway],
})
export class SignalingModule {}
