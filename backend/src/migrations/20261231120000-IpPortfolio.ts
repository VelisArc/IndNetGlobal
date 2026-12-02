import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Intellectual Property Portfolio Management.
 *
 * Tables:
 *   ip_assets            - docketed IP assets (patent, trademark, copyright…)
 *   ip_maintenance_fees  - maintenance fee schedule and payment tracking
 *   ip_documents         - documents attached to an IP asset
 *   ip_agreements        - licence / assignment agreements with royalty terms
 *   ip_events            - append-only portfolio timeline
 */
export class IpPortfolio20261231120000 implements MigrationInterface {
  name = 'IpPortfolio20261231120000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ip_assets (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        docket_number VARCHAR(60) NOT NULL,
        type VARCHAR(20) NOT NULL DEFAULT 'patent'
          CHECK (type IN ('patent','trademark','copyright','trade_secret','design')),
        title VARCHAR(200) NOT NULL,
        country VARCHAR(120),
        jurisdiction VARCHAR(40),
        application_number VARCHAR(80),
        filing_type VARCHAR(20)
          CHECK (filing_type IS NULL OR filing_type IN ('provisional','non_provisional','pct','national_phase','divisional','continuation')),
        filing_date DATE,
        priority_date DATE,
        publication_number VARCHAR(80),
        publication_date DATE,
        grant_number VARCHAR(80),
        grant_date DATE,
        expiry_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','pending','granted','active','expired','abandoned','rejected')),
        inventors TEXT,
        assignee VARCHAR(200),
        attorney VARCHAR(200),
        attorney_docket VARCHAR(80),
        description TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ip_assets_docket UNIQUE (organization_id, docket_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_assets_org ON ip_assets(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_assets_org_type ON ip_assets(organization_id, type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_assets_org_status ON ip_assets(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_assets_expiry ON ip_assets(organization_id, expiry_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_assets_application ON ip_assets(organization_id, application_number)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ip_maintenance_fees (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        asset_id UUID NOT NULL REFERENCES ip_assets(id) ON DELETE CASCADE,
        fee_number INT NOT NULL CHECK (fee_number > 0),
        due_date DATE NOT NULL,
        amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
        currency VARCHAR(10) NOT NULL DEFAULT 'USD',
        grace_period_days INT NOT NULL DEFAULT 60 CHECK (grace_period_days >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'due'
          CHECK (status IN ('due','paid','grace','lapsed')),
        paid_at TIMESTAMPTZ,
        paid_amount NUMERIC(12,2),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ip_fee_asset_number UNIQUE (organization_id, asset_id, fee_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_fees_org ON ip_maintenance_fees(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_fees_asset ON ip_maintenance_fees(organization_id, asset_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_fees_due ON ip_maintenance_fees(organization_id, due_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ip_documents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        asset_id UUID NOT NULL REFERENCES ip_assets(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL DEFAULT 'specification'
          CHECK (type IN ('specification','claims','drawings','office_action','response','certificate','assignment','license')),
        title VARCHAR(200) NOT NULL,
        file_path VARCHAR(500),
        file_size BIGINT,
        mime_type VARCHAR(100),
        document_date DATE,
        page_count INT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_docs_org ON ip_documents(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_docs_asset ON ip_documents(organization_id, asset_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ip_agreements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        asset_id UUID NOT NULL REFERENCES ip_assets(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL DEFAULT 'license'
          CHECK (type IN ('license','assignment')),
        counterparty VARCHAR(200) NOT NULL,
        agreement_number VARCHAR(80),
        effective_date DATE,
        expiration_date DATE,
        territory VARCHAR(200),
        field_of_use VARCHAR(200),
        royalty_rate NUMERIC(5,2) CHECK (royalty_rate IS NULL OR (royalty_rate >= 0 AND royalty_rate <= 100)),
        royalty_basis VARCHAR(200),
        minimum_annual_royalty NUMERIC(12,2) CHECK (minimum_annual_royalty IS NULL OR minimum_annual_royalty >= 0),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','terminated','expired')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_agreements_org ON ip_agreements(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_agreements_asset ON ip_agreements(organization_id, asset_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_agreements_counterparty ON ip_agreements(organization_id, counterparty)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ip_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        entity_type VARCHAR(60) NOT NULL,
        entity_id UUID NOT NULL,
        action VARCHAR(80) NOT NULL,
        detail TEXT,
        actor_id VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_events_org ON ip_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_events_entity ON ip_events(organization_id, entity_type, entity_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ip_events_created ON ip_events(organization_id, created_at)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS ip_events`);
    await runner.query(`DROP TABLE IF EXISTS ip_agreements`);
    await runner.query(`DROP TABLE IF EXISTS ip_documents`);
    await runner.query(`DROP TABLE IF EXISTS ip_maintenance_fees`);
    await runner.query(`DROP TABLE IF EXISTS ip_assets`);
  }
}
