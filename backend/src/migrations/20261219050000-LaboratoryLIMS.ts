import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Laboratory Information Management System (LIMS).
 *
 * Tables:
 *   lims_samples       - received samples with priority and due dates
 *   lims_tests         - analytical tests with acceptance limits and results
 *   lims_instruments   - instruments with calibration schedules
 *   lims_certificates  - certificates of analysis
 *   lims_events        - append-only entity timeline
 */
export class LaboratoryLIMS20261219050000 implements MigrationInterface {
  name = 'LaboratoryLIMS20261219050000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lims_samples (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        source VARCHAR(120),
        matrix VARCHAR(80),
        collected_at DATE,
        received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        status VARCHAR(20) NOT NULL DEFAULT 'received'
          CHECK (status IN ('received','in_progress','completed','rejected','cancelled')),
        priority VARCHAR(20) NOT NULL DEFAULT 'normal'
          CHECK (priority IN ('low','normal','high','urgent')),
        instrument_id UUID,
        technician VARCHAR(120),
        due_date DATE,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_lims_sample_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_sample_org ON lims_samples(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_sample_status ON lims_samples(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lims_tests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        sample_id UUID NOT NULL REFERENCES lims_samples(id) ON DELETE RESTRICT,
        name VARCHAR(200) NOT NULL,
        method VARCHAR(80),
        target_value NUMERIC(12,4),
        lower_limit NUMERIC(12,4),
        upper_limit NUMERIC(12,4),
        units VARCHAR(40),
        measured_value NUMERIC(12,4),
        status VARCHAR(20) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','in_progress','passed','failed','flagged','cancelled')),
        qc_result VARCHAR(10)
          CHECK (qc_result IN ('pass','fail','warning')),
        notes TEXT,
        tested_at TIMESTAMPTZ,
        tested_by VARCHAR(120),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_test_org ON lims_tests(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_test_sample ON lims_tests(organization_id, sample_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_test_status ON lims_tests(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lims_instruments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        manufacturer VARCHAR(120),
        model VARCHAR(120),
        serial_number VARCHAR(120),
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','maintenance','calibration','out_of_service')),
        last_calibrated DATE,
        next_calibration_due DATE,
        calibration_interval_days INTEGER NOT NULL DEFAULT 365 CHECK (calibration_interval_days > 0),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_lims_instrument_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_instrument_org ON lims_instruments(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_instrument_status ON lims_instruments(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lims_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        sample_id UUID NOT NULL REFERENCES lims_samples(id) ON DELETE RESTRICT,
        certificate_number VARCHAR(60) NOT NULL,
        issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        issued_by VARCHAR(120),
        summary TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_lims_certificate_number UNIQUE (organization_id, certificate_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_cert_org ON lims_certificates(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_cert_sample ON lims_certificates(organization_id, sample_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS lims_events (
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
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_event_org ON lims_events(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_lims_event_entity ON lims_events(organization_id, entity_type, entity_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS lims_events`);
    await runner.query(`DROP TABLE IF EXISTS lims_certificates`);
    await runner.query(`DROP TABLE IF EXISTS lims_instruments`);
    await runner.query(`DROP TABLE IF EXISTS lims_tests`);
    await runner.query(`DROP TABLE IF EXISTS lims_samples`);
  }
}
