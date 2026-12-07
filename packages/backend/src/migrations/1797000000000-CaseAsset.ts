import { MigrationInterface, QueryRunner } from 'typeorm';

/** Phase 3: the asset a case is about, page hashes, per-page signatures and the outside checks. */
export class CaseAsset1797000000000 implements MigrationInterface {
  name = 'CaseAsset1797000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "assetRef" varchar`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "assetKey" varchar`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "pageHashes" text`);
    await queryRunner.query(`ALTER TABLE "case_signatures" ADD COLUMN "pagesSignature" text`);
    await queryRunner.query(`CREATE TABLE "case_checks" ("id" varchar PRIMARY KEY NOT NULL, "caseId" varchar NOT NULL, "kind" varchar NOT NULL, "source" varchar NOT NULL, "result" varchar NOT NULL, "detail" text, "by" varchar, "checkedAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE INDEX "IDX_case_checks_caseId" ON "case_checks" ("caseId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "case_checks"`);
  }
}
