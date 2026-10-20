import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotarizationRequestEntity } from '../../entities/notarization-request.entity';
import { NotarizationService } from './notarization.service';
import { NotarizationController } from './notarization.controller';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { SessionModule } from '../session/session.module';
import { PKIModule } from '../pki/pki.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([NotarizationRequestEntity]),
    BlockchainModule,
    SessionModule,
    PKIModule,
  ],
  providers: [NotarizationService],
  controllers: [NotarizationController],
  exports: [NotarizationService]
})
export class NotarizationModule {}
