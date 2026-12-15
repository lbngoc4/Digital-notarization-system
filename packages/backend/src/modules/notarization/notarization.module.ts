import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotarizationRequestEntity } from '../../entities/notarization-request.entity';
import { CASE_ENTITIES } from '../../entities/case.entity';
import { CaseService } from '../cases/case.service';
import { AssetRegistryService } from '../cases/asset-registry.service';
import { CaseController } from '../cases/case.controller';
import { CaseProfilesService } from '../cases/case-profiles.service';
import { CertificationEntity } from '../../entities/certification.entity';
import { CertificationService } from '../certifications/certification.service';
import { CertificationController } from '../certifications/certification.controller';
import { AdminController } from '../admin/admin.controller';
import { AdminService } from '../admin/admin.service';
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
    TypeOrmModule.forFeature([NotarizationRequestEntity, ...CASE_ENTITIES, CertificationEntity]),
    BlockchainModule,
    SessionModule,
    PKIModule,
    IdentityModule,
    AuthModule,
    StorageModule,
  ],
  providers: [NotarizationService, CaseService, CaseProfilesService, AssetRegistryService, CertificationService, AdminService],
  controllers: [NotarizationController, CaseController, CertificationController, AdminController],
  exports: [NotarizationService, CaseService]
})
export class NotarizationModule {}
