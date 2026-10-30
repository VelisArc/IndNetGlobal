import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ecosystem accountability upgrade.
 *
 * Adds an append-only activity ledger (every authenticated write, with a
 * snapshotted actor name/email/role) and explicit attribution on B2B
 * connections so "who invited whom, who accepted" survives member changes.
 */
export class EcosystemAccountability20261030120000
  implements MigrationInterface
{
  name = 'EcosystemAccountability20261030120000';
  transaction = false;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS activity_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id uuid NULL,
        actor_user_id uuid NULL,
        actor_name varchar(200) NULL,
        actor_email varchar(255) NULL,
        actor_role varchar(50) NULL,
        method varchar(10) NOT NULL,
        path varchar(500) NOT NULL,
        action varchar(50) NOT NULL,
        resource_type varchar(100) NULL,
        resource_id varchar(100) NULL,
        status_code integer NULL,
        duration_ms integer NULL,
        ip_address varchar(200) NULL,
        user_agent varchar(500) NULL,
        request_id varchar(100) NULL,
        created_at timestamp NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_activity_org_created ON activity_events (organization_id, created_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_activity_actor_created ON activity_events (actor_user_id, created_at)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_activity_resource ON activity_events (resource_type, resource_id)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_activity_action_created ON activity_events (action, created_at)`,
    );

    if (await queryRunner.hasTable('iam_organization_connections')) {
      await queryRunner.query(
        `ALTER TABLE iam_organization_connections ADD COLUMN IF NOT EXISTS requested_by uuid NULL`,
      );
      await queryRunner.query(
        `ALTER TABLE iam_organization_connections ADD COLUMN IF NOT EXISTS responded_by uuid NULL`,
      );
      await queryRunner.query(
        `ALTER TABLE iam_organization_connections ADD COLUMN IF NOT EXISTS responded_at timestamp NULL`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (await queryRunner.hasTable('iam_organization_connections')) {
      await queryRunner.query(
        `ALTER TABLE iam_organization_connections DROP COLUMN IF EXISTS responded_at`,
      );
      await queryRunner.query(
        `ALTER TABLE iam_organization_connections DROP COLUMN IF EXISTS responded_by`,
      );
      await queryRunner.query(
        `ALTER TABLE iam_organization_connections DROP COLUMN IF EXISTS requested_by`,
      );
    }
    await queryRunner.query(`DROP TABLE IF EXISTS activity_events`);
  }
}
