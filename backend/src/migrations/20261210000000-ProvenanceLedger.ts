import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tamper-evident provenance ledger. Additive only; no existing table is
 * altered. PostgreSQL gets checks, indexes and uniqueness; SQLite is left to
 * the schema bootstrapper for local development.
 */
export class ProvenanceLedger20261210000000 implements MigrationInterface {
  name = 'ProvenanceLedger20261210000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pledger_assets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        asset_code VARCHAR(100) NOT NULL,
        name VARCHAR(200) NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT '',
        serial_number VARCHAR(120),
        sku VARCHAR(120),
        linked_entity_type VARCHAR(60),
        linked_entity_id UUID,
        status VARCHAR(30) NOT NULL DEFAULT 'registered'
          CHECK (status IN ('registered','in_transit','received','in_service','recalled','retired')),
        current_hash VARCHAR(64) NOT NULL DEFAULT '0000000000000000000000000000000000000000000000000000000000000000',
        event_count INTEGER NOT NULL DEFAULT 0,
        merkle_root VARCHAR(64) NOT NULL DEFAULT '0000000000000000000000000000000000000000000000000000000000000000',
        metadata JSONB,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_pledger_asset_code ON pledger_assets(organization_id, asset_code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pledger_asset_org_status ON pledger_assets(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pledger_asset_org_category ON pledger_assets(organization_id, category)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pledger_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        asset_id UUID NOT NULL,
        sequence INTEGER NOT NULL,
        event_type VARCHAR(30) NOT NULL
          CHECK (event_type IN ('registered','manufactured','inspected','shipped','received','stored','transferred','serviced','certified','recalled','retired','custom')),
        previous_hash VARCHAR(64) NOT NULL,
        event_hash VARCHAR(64) NOT NULL,
        occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        location VARCHAR(200) NOT NULL DEFAULT '',
        description TEXT NOT NULL DEFAULT '',
        payload JSONB,
        actor_name VARCHAR(200) NOT NULL DEFAULT '',
        actor_user_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_pledger_event_sequence ON pledger_events(organization_id, asset_id, sequence)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pledger_event_asset_seq ON pledger_events(organization_id, asset_id, sequence)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pledger_event_type ON pledger_events(organization_id, event_type)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pledger_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        asset_id UUID NOT NULL,
        certificate_number VARCHAR(60) NOT NULL,
        public_token VARCHAR(64) NOT NULL,
        issued_to VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(30) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','expired','revoked')),
        chain_head VARCHAR(64) NOT NULL,
        merkle_root VARCHAR(64) NOT NULL,
        event_count INTEGER NOT NULL DEFAULT 0,
        valid_until TIMESTAMPTZ,
        summary JSONB,
        issued_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_pledger_cert_number ON pledger_certificates(organization_id, certificate_number)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS uix_pledger_cert_token ON pledger_certificates(public_token)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pledger_cert_org_status ON pledger_certificates(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS pledger_verifications (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        asset_id UUID,
        certificate_id UUID,
        public_token VARCHAR(64) NOT NULL DEFAULT '',
        method VARCHAR(30) NOT NULL DEFAULT 'chain',
        result VARCHAR(20) NOT NULL DEFAULT 'valid',
        events_checked INTEGER NOT NULL DEFAULT 0,
        details JSONB,
        verified_by VARCHAR(200) NOT NULL DEFAULT '',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pledger_verification_org ON pledger_verifications(organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_pledger_verification_token ON pledger_verifications(public_token)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS pledger_verifications`);
    await runner.query(`DROP TABLE IF EXISTS pledger_certificates`);
    await runner.query(`DROP TABLE IF EXISTS pledger_events`);
    await runner.query(`DROP TABLE IF EXISTS pledger_assets`);
  }
}
