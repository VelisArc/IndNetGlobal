import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * SCIM Provisioning (RFC 7643 / 7644): users, groups, schemas and service
 * provider configuration for enterprise identity lifecycle management.
 * Additive only; SQLite builds its schema from the entities.
 */
export class ScimProvisioning20261231010000 implements MigrationInterface {
  name = 'ScimProvisioning20261231010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS scim_users (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        external_id varchar(200),
        user_name varchar(200) NOT NULL,
        display_name varchar(200),
        name jsonb NOT NULL DEFAULT '{}',
        emails jsonb NOT NULL DEFAULT '[]',
        phone_numbers jsonb,
        addresses jsonb,
        groups jsonb,
        roles jsonb,
        active boolean NOT NULL DEFAULT true,
        status varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive','pending')),
        password varchar(500),
        created_by uuid NOT NULL,
        last_modified_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_scim_user_org_user_name ON scim_users (organization_id, user_name)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_scim_user_org_external_id ON scim_users (organization_id, external_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_scim_user_org_status ON scim_users (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS IDX_scim_user_org_emails ON scim_users USING GIN (emails)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS scim_groups (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        external_id varchar(200),
        display_name varchar(200) NOT NULL,
        members jsonb,
        meta jsonb,
        status varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
        created_by uuid NOT NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_scim_group_org_display_name ON scim_groups (organization_id, display_name)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS UQ_scim_group_org_external_id ON scim_groups (organization_id, external_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    for (const table of ['scim_groups', 'scim_users']) {
      await runner.query(`DROP TABLE IF EXISTS ${table}`);
    }
  }
}
