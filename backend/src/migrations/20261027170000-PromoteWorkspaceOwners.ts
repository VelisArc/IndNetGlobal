import { MigrationInterface, QueryRunner } from 'typeorm';

/** Give each existing workspace its own distinct owner role. */
export class PromoteWorkspaceOwners20261027170000 implements MigrationInterface {
  name = 'PromoteWorkspaceOwners20261027170000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('iam_users'))) return;
    await queryRunner.query(`
      UPDATE iam_users AS member
      SET role = 'workspace_owner'
      WHERE member.role = 'org_admin'
        AND member.id = (
          SELECT original_admin.id
          FROM iam_users AS original_admin
          WHERE original_admin.organization_id = member.organization_id
            AND original_admin.role = 'org_admin'
          ORDER BY original_admin.created_at ASC, original_admin.id ASC
          LIMIT 1
        )
    `);
  }

  public async down(): Promise<void> {
    // Ownership is business data; automatically demoting workspace owners on
    // rollback could silently transfer ownership, so the migration is forward-only.
  }
}
