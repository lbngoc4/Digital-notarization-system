import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import { IdentityModule } from './modules/identity/identity.module';
import { SignalingModule } from './modules/signaling/signaling.module';
import { SessionModule } from './modules/session/session.module';
import { BlockchainModule } from './modules/blockchain/blockchain.module';
import { PKIModule } from './modules/pki/pki.module';
import { NotarizationModule } from './modules/notarization/notarization.module';
import { AuthModule } from './modules/auth/auth.module';
import { ENTITIES } from './database/data-source';
import { MIGRATIONS } from './migrations';

@Module({
  imports: [
    ConfigModule.forRoot({ load: [configuration], isGlobal: true }),
    // Per-IP limits; applied per controller with ThrottlerGuard (HTTP only, never on the WebSocket gateway)
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: Number(process.env.THROTTLE_LIMIT) || 600 }]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'sqlite' as const,
        database: String(config.get('database.database') ?? './notarization.db'),
        entities: ENTITIES,
        // The schema only ever changes through reviewed migrations (src/migrations), never by guessing from the entities
        migrations: MIGRATIONS,
        migrationsRun: true,
        synchronize: false,
        logging: false,
      }),
    }),
    IdentityModule,
    SignalingModule,
    SessionModule,
    BlockchainModule,
    PKIModule,
    NotarizationModule,
    AuthModule,
  ],
})
export class AppModule {}
