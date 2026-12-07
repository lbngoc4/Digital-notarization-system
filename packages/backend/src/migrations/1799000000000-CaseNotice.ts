import { MigrationInterface, QueryRunner } from 'typeorm';

/** Phase 5: the public notice (a waiting period, a confirmation by the commune) and complaints against it. */
export class CaseNotice1799000000000 implements MigrationInterface {
  name = 'CaseNotice1799000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "noticeEndsAt" datetime`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "noticeConfirmedAt" datetime`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "noticeLocation" varchar`);
    await queryRunner.query(`CREATE TABLE "case_complaints" ("id" varchar PRIMARY KEY NOT NULL, "caseId" varchar NOT NULL, "text" text NOT NULL, "contact" varchar, "resolvedAt" datetime, "outcome" varchar, "note" text, "resolvedBy" varchar, "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE INDEX "IDX_case_complaints_caseId" ON "case_complaints" ("caseId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "case_complaints"`);
  }
}
