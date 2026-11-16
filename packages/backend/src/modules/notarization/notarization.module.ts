import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotarizationRequestEntity } from '../../entities/notarization-request.entity';
import { NotarizationService } from './notarization.service';
import { NotarizationController } from './notarization.controller';
import { BlockchainModule } from '../blockchain/blockchain.module';
import { SessionModule } from '../session/session.module';
import { PKIModule } from '../pki/pki.module';
import { IdentityModule } from '../identity/identity.module';
import { AuthModule } from '../auth/auth.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([NotarizationRequestEntity]),
    BlockchainModule,
    SessionModule,
    PKIModule,
    IdentityModule,
    AuthModule,
    StorageModule,
  ],
  providers: [NotarizationService],
  controllers: [NotarizationController],
  exports: [NotarizationService]
})
export class NotarizationModule {}
