import { MigrationInterface, QueryRunner } from 'typeorm';

/** Rename the platform-wide super_admin role to Owner. */
export class ConvertSuperAdminsToOwners20261026160000
  implements MigrationInterface
{
  name = 'ConvertSuperAdminsToOwners20261026160000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('iam_users'))) return;
    await queryRunner.query(
      `UPDATE iam_users SET role = 'owner' WHERE role = 'super_admin'`,
    );
  }

  // The role rename is intentionally permanent. Reverting every owner on
  // rollback could demote owners appointed after this migration ran.
  public async down(): Promise<void> {}
}
