import { MigrationInterface, QueryRunner } from 'typeorm';

/** Phase 4: the channel a case runs in, an urgent (time-limited) case, and whether a witness is required. */
export class CaseWill1798000000000 implements MigrationInterface {
  name = 'CaseWill1798000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "channel" varchar NOT NULL DEFAULT 'E_DIRECT'`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "urgent" boolean NOT NULL DEFAULT 0`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "needsWitness" boolean NOT NULL DEFAULT 0`);
  }

  public async down(): Promise<void> {
    // SQLite cannot drop a column in place; the extra columns are harmless
  }
}
