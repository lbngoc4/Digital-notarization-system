import { MigrationInterface, QueryRunner } from 'typeorm';

/** Multi-party cases (profiles): the case, its parties, their signatures and an append-only event log. */
export class Cases1795000000000 implements MigrationInterface {
  name = 'Cases1795000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE "cases" ("id" varchar PRIMARY KEY NOT NULL, "profileId" varchar NOT NULL, "profileVersion" integer NOT NULL, "profileHash" varchar NOT NULL, "onChainId" varchar, "docHash" varchar NOT NULL, "docName" varchar, "state" varchar NOT NULL DEFAULT ('INITIATED'), "expiresAt" datetime, "ipfsCid" varchar, "docSize" integer, "docBackend" varchar, "videoSessionHash" varchar, "notaryAddress" varchar, "notaryDid" varchar, "caSignature" varchar, "caEnvelope" text, "sbtTokenId" varchar, "partiesRoot" varchar, "certificateNumber" varchar, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_cases_certificate_number" ON "cases" ("certificateNumber")`);
    await queryRunner.query(`CREATE TABLE "case_parties" ("id" varchar PRIMARY KEY NOT NULL, "caseId" varchar NOT NULL, "position" integer NOT NULL, "role" varchar NOT NULL, "address" varchar NOT NULL, "did" varchar, "status" varchar NOT NULL DEFAULT ('INVITED'), "commitment" varchar, "zkpProofJson" text, "publicSignals" varchar, "videoRoomId" varchar NOT NULL, "videoSessionHash" varchar, "joinedAt" datetime, "createdAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_case_party_position" ON "case_parties" ("caseId", "position")`);
    await queryRunner.query(`CREATE INDEX "IDX_case_parties_caseId" ON "case_parties" ("caseId")`);
    await queryRunner.query(`CREATE INDEX "IDX_case_parties_videoRoomId" ON "case_parties" ("videoRoomId")`);
    await queryRunner.query(`CREATE TABLE "case_signatures" ("id" varchar PRIMARY KEY NOT NULL, "caseId" varchar NOT NULL, "position" integer NOT NULL, "address" varchar NOT NULL, "docHash" varchar NOT NULL, "scheme" varchar NOT NULL DEFAULT ('EIP712-PartySign'), "signature" varchar NOT NULL, "signedAt" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_case_signature_party" ON "case_signatures" ("caseId", "position")`);
    await queryRunner.query(`CREATE INDEX "IDX_case_signatures_caseId" ON "case_signatures" ("caseId")`);
    await queryRunner.query(`CREATE TABLE "case_events" ("id" integer PRIMARY KEY AUTOINCREMENT NOT NULL, "caseId" varchar NOT NULL, "actor" varchar NOT NULL, "type" varchar NOT NULL, "payload" text, "at" datetime NOT NULL DEFAULT (datetime('now')))`);
    await queryRunner.query(`CREATE INDEX "IDX_case_events_caseId" ON "case_events" ("caseId")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "case_events"`);
    await queryRunner.query(`DROP TABLE "case_signatures"`);
    await queryRunner.query(`DROP TABLE "case_parties"`);
    await queryRunner.query(`DROP TABLE "cases"`);
  }
}
