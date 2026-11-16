import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { NotarizationRequestEntity } from '../entities/notarization-request.entity';
import { SessionEntity } from '../entities/session.entity';
import { MIGRATIONS } from '../migrations';

export const ENTITIES = [NotarizationRequestEntity, SessionEntity];

/** Used by the TypeORM CLI (npm run migration:*). The application builds the same options from its config. */
export default new DataSource({
  type: 'sqlite',
  database: process.env.DB_DATABASE || './notarization.db',
  entities: ENTITIES,
  migrations: MIGRATIONS,
  synchronize: false,
});
