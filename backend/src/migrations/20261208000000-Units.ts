import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Unit of Measure: tenant units, explicit conversion rules and the
 * normalisation ledger that records how converted figures were derived.
 */
export class Units20261208000000 implements MigrationInterface {
  name = 'Units20261208000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS uom_units (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(20) NOT NULL,
        name VARCHAR(100) NOT NULL,
        dimension VARCHAR(20) NOT NULL
          CHECK (dimension IN ('mass','volume','length','count','time','area','energy','pressure')),
        factor NUMERIC(20,10) NOT NULL DEFAULT 1 CHECK (factor > 0),
        pack_size NUMERIC(20,6),
        pack_base_unit_id UUID,
        aliases TEXT,
        decimals INT NOT NULL DEFAULT 6 CHECK (decimals BETWEEN 0 AND 6),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive')),
        is_standard BOOLEAN NOT NULL DEFAULT false,
        description VARCHAR(500),
        created_by UUID,
        updated_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_uom_unit_org_code" ON uom_units (organization_id, code)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_uom_unit_org_dimension" ON uom_units (organization_id, dimension)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_uom_unit_org_status" ON uom_units (organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS uom_conversions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        from_unit_id UUID NOT NULL,
        to_unit_id UUID NOT NULL,
        factor NUMERIC(20,10) NOT NULL CHECK (factor > 0),
        rationale VARCHAR(300),
        effective_from DATE,
        effective_to DATE,
        is_active BOOLEAN NOT NULL DEFAULT true,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_uom_conversion_pair" ON uom_conversions (organization_id, from_unit_id, to_unit_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_uom_conversion_org_from_to" ON uom_conversions (organization_id, from_unit_id, to_unit_id)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS uom_normalisations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        from_unit VARCHAR(20) NOT NULL,
        to_unit VARCHAR(20) NOT NULL,
        source_quantity NUMERIC(20,6) NOT NULL,
        converted_quantity NUMERIC(20,6) NOT NULL,
        applied_factor NUMERIC(20,10) NOT NULL,
        source VARCHAR(20) NOT NULL DEFAULT 'catalog',
        context_type VARCHAR(60),
        context_id VARCHAR(100),
        actor_user_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_uom_normalisation_org_created" ON uom_normalisations (organization_id, created_at)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_uom_normalisation_context" ON uom_normalisations (organization_id, context_type, context_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS uom_normalisations');
    await runner.query('DROP TABLE IF EXISTS uom_conversions');
    await runner.query('DROP TABLE IF EXISTS uom_units');
  }
}
