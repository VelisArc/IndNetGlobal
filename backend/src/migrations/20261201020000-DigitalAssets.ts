import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Digital Asset Management: assets, versions, shares, expiration, watermarking.
 */
export class DigitalAssets20261201020000 implements MigrationInterface {
  name = 'DigitalAssets20261201020000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS digital_assets (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      original_filename varchar(500) NOT NULL,
      storage_path varchar(200) NOT NULL,
      storage_key varchar(200) NOT NULL,
      mime_type varchar(100) NOT NULL,
      size_bytes bigint NOT NULL,
      sha256 varchar(128),
      folder varchar(100),
      description text,
      tags jsonb NOT NULL DEFAULT '[]'::jsonb,
      metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
      status varchar(20) NOT NULL DEFAULT 'active',
      version integer NOT NULL DEFAULT 1,
      parent_version_id uuid,
      expires_at timestamp,
      is_watermarked boolean NOT NULL DEFAULT false,
      is_public boolean NOT NULL DEFAULT false,
      created_by uuid,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_digital_asset_org_status" ON digital_assets (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_digital_asset_org_folder" ON digital_assets (organization_id, folder)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_digital_asset_filename" ON digital_assets (original_filename)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS digital_asset_versions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      asset_id uuid NOT NULL,
      version integer NOT NULL,
      storage_path varchar(200) NOT NULL,
      storage_key varchar(200) NOT NULL,
      size_bytes bigint NOT NULL,
      sha256 varchar(128),
      change_note text,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_digital_asset_version" FOREIGN KEY (asset_id) REFERENCES digital_assets(id) ON DELETE CASCADE
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_digital_asset_version_asset" ON digital_asset_versions (asset_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS digital_asset_shares (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      asset_id uuid NOT NULL,
      share_token varchar(80) NOT NULL,
      permission varchar(20) NOT NULL DEFAULT 'view',
      shared_with_email varchar(255),
      expires_at timestamp,
      access_count integer NOT NULL DEFAULT 0,
      last_accessed_at timestamp,
      password_protected boolean NOT NULL DEFAULT false,
      password_hash varchar(255),
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_digital_asset_share" FOREIGN KEY (asset_id) REFERENCES digital_assets(id) ON DELETE CASCADE
    )`);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_digital_asset_share_token" ON digital_asset_shares (share_token)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_digital_asset_share_asset" ON digital_asset_shares (asset_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_digital_asset_share_org_expires" ON digital_asset_shares (organization_id, expires_at)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS digital_asset_shares');
    await runner.query('DROP TABLE IF EXISTS digital_asset_versions');
    await runner.query('DROP TABLE IF EXISTS digital_assets');
  }
}
