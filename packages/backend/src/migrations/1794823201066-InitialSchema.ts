import { MigrationInterface, QueryRunner } from "typeorm";

export class InitialSchema1794823201066 implements MigrationInterface {
    name = 'InitialSchema1794823201066'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "notarization_requests" ("id" varchar PRIMARY KEY NOT NULL, "onChainId" varchar, "citizenDid" varchar NOT NULL, "citizenAddress" varchar NOT NULL, "docHash" varchar NOT NULL, "docName" varchar, "documentType" varchar, "ipfsCid" varchar, "docSize" integer, "docBackend" varchar, "state" varchar NOT NULL DEFAULT ('INITIATED'), "videoSessionHash" varchar, "videoRoomId" varchar, "notaryAddress" varchar, "notaryDid" varchar, "caSignature" varchar, "caEnvelope" text, "sbtTokenId" varchar, "zkpProofJson" text, "publicSignals" varchar, "citizenIdCommitmentHash" varchar, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), "updatedAt" datetime NOT NULL DEFAULT (datetime('now')))`);
        await queryRunner.query(`CREATE TABLE "sessions" ("id" varchar PRIMARY KEY NOT NULL, "roomId" varchar NOT NULL, "citizenAddress" varchar, "notaryAddress" varchar, "requestId" varchar, "isActive" boolean NOT NULL DEFAULT (0), "startedAt" datetime, "endedAt" datetime, "notaryId" varchar, "notaryDid" varchar, "presenceJson" text, "ledgerJson" text, "sealedRecordJson" text, "videoSessionHash" varchar, "chunkHashes" text, "createdAt" datetime NOT NULL DEFAULT (datetime('now')), CONSTRAINT "UQ_d3b8d4216196711835291bd4083" UNIQUE ("roomId"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "sessions"`);
        await queryRunner.query(`DROP TABLE "notarization_requests"`);
    }

}
