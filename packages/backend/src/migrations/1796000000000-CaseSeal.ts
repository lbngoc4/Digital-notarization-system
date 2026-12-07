import { MigrationInterface, QueryRunner } from 'typeorm';

/** Phase 2: organization seal, time-stamp token, refusal with a reason, and the photo of each signer. */
export class CaseSeal1796000000000 implements MigrationInterface {
  name = 'CaseSeal1796000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "orgSeal" text`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "timestampToken" text`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "rejectedAt" datetime`);
    await queryRunner.query(`ALTER TABLE "cases" ADD COLUMN "rejectReason" text`);
    await queryRunner.query(`CREATE TABLE "case_evidence" ("id" varchar PRIMARY KEY NOT NULL, "caseId" varchar NOT NULL, "position" integer NOT NULL, "kind" varchar NOT NULL DEFAULT ('SIGNING_PHOTO'), "mime" varchar NOT NULL, "size" integer NOT NULL, "sha256" varchar NOT NULL, "storageRef" varchar NOT NULL, "capturedAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_case_evidence_party_kind" ON "case_evidence" ("caseId", "position", "kind")`);
    await queryRunner.query(`CREATE INDEX "IDX_case_evidence_caseId" ON "case_evidence" ("caseId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "case_evidence"`);
    // SQLite cannot drop columns portably here; the added columns are nullable and harmless
  }
}
