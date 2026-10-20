import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import configuration from './config/configuration';
import { IdentityModule } from './modules/identity/identity.module';
import { SignalingModule } from './modules/signaling/signaling.module';
import { SessionModule } from './modules/session/session.module';
import { DocumentModule } from './modules/document/document.module';
import { BlockchainModule } from './modules/blockchain/blockchain.module';
import { PKIModule } from './modules/pki/pki.module';
import { NotarizationModule } from './modules/notarization/notarization.module';
import { NotarizationRequestEntity } from './entities/notarization-request.entity';
import { SessionEntity } from './entities/session.entity';
import { CitizenEntity } from './entities/citizen.entity';

@Module({
  imports: [
    ConfigModule.forRoot({ load: [configuration], isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'sqlite' as const,
        database: String(config.get('database.database') ?? './notarization.db'),
        entities: [NotarizationRequestEntity, SessionEntity, CitizenEntity],
        synchronize: true, // Auto-create tables in dev
        logging: false,
      }),
    }),
    IdentityModule,
    SignalingModule,
    SessionModule,
    DocumentModule,
    BlockchainModule,
    PKIModule,
    NotarizationModule,
  ],
})
export class AppModule {}
