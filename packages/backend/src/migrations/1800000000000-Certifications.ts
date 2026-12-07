import { MigrationInterface, QueryRunner } from 'typeorm';

/** Phase 6: the register of light certifications (certified copies, signature certification). */
export class Certifications1800000000000 implements MigrationInterface {
  name = 'Certifications1800000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "certifications" ("id" varchar PRIMARY KEY NOT NULL, "kind" varchar NOT NULL, "year" integer NOT NULL, "seq" integer NOT NULL, "number" varchar NOT NULL, "docHash" varchar NOT NULL, "docName" varchar, "documentKind" varchar, "signerDid" varchar, "pageCount" integer, "notaryId" varchar NOT NULL, "notaryDid" varchar NOT NULL, "payload" text NOT NULL, "leaf" varchar NOT NULL, "batchId" integer, "leafIndex" integer, "proof" text, "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_certifications_register" ON "certifications" ("kind", "year", "seq")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_certifications_number" ON "certifications" ("number")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "certifications"`);
  }
}
