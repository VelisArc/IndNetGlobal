import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Two-factor enrollment used to keep the unverified TOTP secret only in
 * process memory, which broke enrollments on restart and across instances.
 * Store it on the user row until the first valid code promotes it.
 */
export class AddTotpPendingSecret20261025120000
  implements MigrationInterface
{
  name = 'AddTotpPendingSecret20261025120000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // On a brand-new database the baseline schema is created from entity
    // metadata after migrations run, so the table may legitimately be absent
    // here. In that case the entity definition already includes the column.
    if (!(await queryRunner.hasTable('iam_users'))) return;
    await queryRunner.query(
      `ALTER TABLE "iam_users" ADD COLUMN IF NOT EXISTS "totp_pending_secret" character varying(255)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('iam_users'))) return;
    await queryRunner.query(
      `ALTER TABLE "iam_users" DROP COLUMN IF EXISTS "totp_pending_secret"`,
    );
  }
}
