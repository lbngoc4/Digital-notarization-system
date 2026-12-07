import { MigrationInterface, QueryRunner } from 'typeorm';

/** Phase 6: amendments and cancellations (a new case linked to the original), corrections, copies, court revocation. */
export class CaseLifecycle1801000000000 implements MigrationInterface {
  name = 'CaseLifecycle1801000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "amendsCaseId" varchar`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "amendKind" varchar`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "cancelledByCaseId" varchar`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "cancelledAt" datetime`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "courtRef" varchar`);
    await queryRunner.query(`CREATE TABLE "case_notes" ("id" varchar PRIMARY KEY NOT NULL, "caseId" varchar NOT NULL, "kind" varchar NOT NULL, "seq" integer NOT NULL, "text" text NOT NULL, "by" varchar, "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE INDEX "IDX_case_notes_caseId" ON "case_notes" ("caseId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "case_notes"`);
  }
}
