import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the public certificate number (CC-<year>-<6-digit sequence>) and gives every certificate that was minted
 * before this migration a number, oldest first, so the numbers are unique and follow the order of issue.
 */
export class CertificateNumber1794900000000 implements MigrationInterface {
  name = 'CertificateNumber1794900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "notarization_requests" ADD COLUMN "certificateNumber" varchar`);
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_notarization_certificate_number" ON "notarization_requests" ("certificateNumber")`);

    const rows: { id: string; createdAt: string }[] = await queryRunner.query(
      `SELECT "id", "createdAt" FROM "notarization_requests" WHERE "sbtTokenId" IS NOT NULL ORDER BY "createdAt" ASC, "id" ASC`,
    );
    const perYear = new Map<string, number>();
    for (const row of rows) {
      const year = String(row.createdAt).slice(0, 4);
      const seq = (perYear.get(year) ?? 0) + 1;
      perYear.set(year, seq);
      await queryRunner.query(`UPDATE "notarization_requests" SET "certificateNumber" = ? WHERE "id" = ?`, [
        `CC-${year}-${String(seq).padStart(6, '0')}`,
        row.id,
      ]);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "UQ_notarization_certificate_number"`);
    await queryRunner.query(`ALTER TABLE "notarization_requests" DROP COLUMN "certificateNumber"`);
  }
}
