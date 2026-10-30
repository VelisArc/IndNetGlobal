import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hardening sweep for governance surfaces:
 *  - durable connection attribution snapshots,
 *  - one unordered connection pair per two organisations,
 *  - reviewer notes kept separate from applicant notes,
 *  - at most one live verification case per organisation.
 *
 * Additive and idempotent. The indexes are partial/expression indexes that
 * TypeORM's synchronizer cannot express, so they live only in migrations.
 */
export class HardeningSweep20261030160000 implements MigrationInterface {
  name = 'HardeningSweep20261030160000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') {
      // Development builds the schema with synchronize(); the entity
      // definitions already carry the new nullable columns.
      return;
    }

    await queryRunner.query(
      `ALTER TABLE iam_organization_connections
         ADD COLUMN IF NOT EXISTS requested_by_name varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE iam_organization_connections
         ADD COLUMN IF NOT EXISTS responded_by_name varchar(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE public_verification_cases
         ADD COLUMN IF NOT EXISTS review_notes text`,
    );

    // Backfill names for requests created before the snapshot columns existed.
    await queryRunner.query(
      `UPDATE iam_organization_connections c
          SET requested_by_name = COALESCE(
                NULLIF(TRIM(u.first_name || ' ' || u.last_name), ''),
                u.email
              )
         FROM iam_users u
        WHERE c.requested_by = u.id
          AND c.requested_by_name IS NULL`,
    );
    await queryRunner.query(
      `UPDATE iam_organization_connections c
          SET responded_by_name = COALESCE(
                NULLIF(TRIM(u.first_name || ' ' || u.last_name), ''),
                u.email
              )
         FROM iam_users u
        WHERE c.responded_by = u.id
          AND c.responded_by_name IS NULL`,
    );

    // One row per unordered pair. The service already treats A→B and B→A as
    // the same relationship; this makes the rule atomic.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS ux_connection_unordered_pair
         ON iam_organization_connections (
           (CASE WHEN sender_org_id < receiver_org_id
                 THEN sender_org_id ELSE receiver_org_id END),
           (CASE WHEN sender_org_id < receiver_org_id
                 THEN receiver_org_id ELSE sender_org_id END)
         )`,
    );

    // Only one case may sit in the review queue per organisation.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS ux_verification_case_pending
         ON public_verification_cases (org_id)
         WHERE status IN ('pending', 'in_review')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    if (queryRunner.connection.options.type !== 'postgres') return;
    await queryRunner.query(
      `DROP INDEX IF EXISTS ux_verification_case_pending`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS ux_connection_unordered_pair`,
    );
    await queryRunner.query(
      `ALTER TABLE public_verification_cases DROP COLUMN IF EXISTS review_notes`,
    );
    await queryRunner.query(
      `ALTER TABLE iam_organization_connections DROP COLUMN IF EXISTS responded_by_name`,
    );
    await queryRunner.query(
      `ALTER TABLE iam_organization_connections DROP COLUMN IF EXISTS requested_by_name`,
    );
  }
}
