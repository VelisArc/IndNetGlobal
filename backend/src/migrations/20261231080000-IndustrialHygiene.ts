import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Industrial Hygiene & Exposure Monitoring.
 *
 * Seven additive tables covering hazardous agents with occupational exposure
 * limits, sampling plans, exposure samples, exposure assessments driven by the
 * control hierarchy, engineering/administrative/PPE controls with residual
 * indices, respirator fit tests with medical clearance, and acute exposure
 * incidents. PostgreSQL only; SQLite development builds the schema from the
 * entities.
 */
export class IndustrialHygiene20261231080000 implements MigrationInterface {
  name = 'IndustrialHygiene20261231080000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ih_agents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        cas_number VARCHAR(40) NOT NULL DEFAULT '',
        agent_type VARCHAR(24) NOT NULL DEFAULT 'chemical'
          CHECK (agent_type IN ('chemical','physical_noise','physical_vibration','physical_thermal','biological','ergonomic','dust','respirable')),
        exposure_route VARCHAR(16) NOT NULL DEFAULT 'inhalation'
          CHECK (exposure_route IN ('inhalation','dermal','ingestion','injection')),
        tlv_twa NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (tlv_twa >= 0),
        tlv_stel NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (tlv_stel >= 0),
        tlv_ceiling NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (tlv_ceiling >= 0),
        oel_limit NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (oel_limit >= 0),
        unit VARCHAR(12) NOT NULL DEFAULT 'mg_m3'
          CHECK (unit IN ('ppm','mg_m3','ug_m3','db_a','m_s2')),
        is_carcinogen BOOLEAN NOT NULL DEFAULT FALSE,
        is_sensitizer BOOLEAN NOT NULL DEFAULT FALSE,
        skin_notation BOOLEAN NOT NULL DEFAULT FALSE,
        source VARCHAR(12) NOT NULL DEFAULT 'ACGIH'
          CHECK (source IN ('ACGIH','OSHA','EU','internal')),
        synopsis TEXT NOT NULL DEFAULT '',
        status VARCHAR(16) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','under_review','archived')),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ih_agent_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_agent_org_type ON ih_agents(organization_id, agent_type, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_agent_org_name ON ih_agents(organization_id, name)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ih_sampling_plans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        plan_number VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        agent_id UUID NOT NULL REFERENCES ih_agents(id) ON DELETE CASCADE,
        agent_code VARCHAR(40) NOT NULL DEFAULT '',
        agent_name VARCHAR(200) NOT NULL DEFAULT '',
        area VARCHAR(120) NOT NULL DEFAULT '',
        department VARCHAR(120) NOT NULL DEFAULT '',
        job_roles TEXT NOT NULL DEFAULT '',
        required_frequency_days INTEGER NOT NULL DEFAULT 90 CHECK (required_frequency_days >= 1),
        method VARCHAR(120) NOT NULL DEFAULT '',
        regulatory_driver VARCHAR(200) NOT NULL DEFAULT '',
        next_due_date DATE,
        last_sample_date DATE,
        sample_count INTEGER NOT NULL DEFAULT 0 CHECK (sample_count >= 0),
        status VARCHAR(16) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','overdue','suspended')),
        assigned_to VARCHAR(100),
        assigned_name VARCHAR(200) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ih_plan_number UNIQUE (organization_id, plan_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_plan_org_status ON ih_sampling_plans(organization_id, status, next_due_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_plan_org_agent ON ih_sampling_plans(organization_id, agent_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ih_samples (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        sample_number VARCHAR(40) NOT NULL,
        plan_id UUID NOT NULL REFERENCES ih_sampling_plans(id) ON DELETE CASCADE,
        plan_number VARCHAR(40) NOT NULL DEFAULT '',
        worker_id VARCHAR(100),
        worker_name VARCHAR(200) NOT NULL DEFAULT '',
        role VARCHAR(120) NOT NULL DEFAULT '',
        area VARCHAR(120) NOT NULL DEFAULT '',
        agent_id UUID NOT NULL REFERENCES ih_agents(id) ON DELETE CASCADE,
        agent_code VARCHAR(40) NOT NULL DEFAULT '',
        agent_name VARCHAR(200) NOT NULL DEFAULT '',
        tlv_twa NUMERIC(14,4) NOT NULL DEFAULT 0,
        tlv_stel NUMERIC(14,4) NOT NULL DEFAULT 0,
        tlv_ceiling NUMERIC(14,4) NOT NULL DEFAULT 0,
        sampling_start DATE,
        sampling_end DATE,
        duration_minutes INTEGER NOT NULL DEFAULT 0 CHECK (duration_minutes >= 0),
        flow_rate_l_min NUMERIC(12,4) NOT NULL DEFAULT 0 CHECK (flow_rate_l_min >= 0),
        target_volume_l NUMERIC(12,4) NOT NULL DEFAULT 0 CHECK (target_volume_l >= 0),
        result_value NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (result_value >= 0),
        result_unit VARCHAR(12) NOT NULL DEFAULT 'mg_m3',
        exposure_index NUMERIC(10,2) NOT NULL DEFAULT 0,
        stel_exceeded BOOLEAN NOT NULL DEFAULT FALSE,
        ceiling_exceeded BOOLEAN NOT NULL DEFAULT FALSE,
        status VARCHAR(20) NOT NULL DEFAULT 'valid'
          CHECK (status IN ('valid','invalid_flow','invalid_duration','voided')),
        laboratory VARCHAR(200) NOT NULL DEFAULT '',
        lab_reference VARCHAR(120) NOT NULL DEFAULT '',
        method_blank BOOLEAN NOT NULL DEFAULT FALSE,
        parent_sample_id UUID,
        reviewed_by VARCHAR(100),
        reviewed_at DATE,
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ih_sample_number UNIQUE (organization_id, sample_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_sample_org_plan ON ih_samples(organization_id, plan_id, sampling_start)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_sample_org_agent ON ih_samples(organization_id, agent_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_sample_org_worker ON ih_samples(organization_id, worker_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ih_assessments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        assessment_number VARCHAR(40) NOT NULL,
        area VARCHAR(120) NOT NULL DEFAULT '',
        department VARCHAR(120) NOT NULL DEFAULT '',
        agent_group VARCHAR(200) NOT NULL DEFAULT '',
        agent_id UUID NOT NULL REFERENCES ih_agents(id) ON DELETE CASCADE,
        agent_code VARCHAR(40) NOT NULL DEFAULT '',
        worker_count INTEGER NOT NULL DEFAULT 0 CHECK (worker_count >= 0),
        highest_sample_id UUID,
        highest_sample_number VARCHAR(40) NOT NULL DEFAULT '',
        highest_result NUMERIC(14,4) NOT NULL DEFAULT 0,
        result_unit VARCHAR(12) NOT NULL DEFAULT 'mg_m3',
        exposure_index NUMERIC(10,2) NOT NULL DEFAULT 0,
        risk_rating VARCHAR(20) NOT NULL DEFAULT 'acceptable'
          CHECK (risk_rating IN ('acceptable','action_required','unacceptable','intolerable')),
        control_hierarchy VARCHAR(20) NOT NULL DEFAULT 'administrative'
          CHECK (control_hierarchy IN ('elimination','substitution','engineering','administrative','ppe')),
        recommended_controls TEXT NOT NULL DEFAULT '',
        review_due_date DATE,
        assessed_by VARCHAR(100),
        assessed_by_name VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(16) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','in_review','approved','closed')),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ih_assessment_number UNIQUE (organization_id, assessment_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_assessment_org_status ON ih_assessments(organization_id, status, exposure_index)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_assessment_org_agent ON ih_assessments(organization_id, agent_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ih_controls (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        control_number VARCHAR(40) NOT NULL,
        assessment_id UUID NOT NULL REFERENCES ih_assessments(id) ON DELETE CASCADE,
        assessment_number VARCHAR(40) NOT NULL DEFAULT '',
        hierarchy_level VARCHAR(20) NOT NULL DEFAULT 'administrative'
          CHECK (hierarchy_level IN ('elimination','substitution','engineering','administrative','ppe')),
        description TEXT NOT NULL DEFAULT '',
        implemented_date DATE,
        effectiveness_rating NUMERIC(8,2) NOT NULL DEFAULT 0,
        verification_date DATE,
        residual_index NUMERIC(10,2) NOT NULL DEFAULT 0 CHECK (residual_index >= 0),
        owner_id VARCHAR(100),
        owner_name VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'planned'
          CHECK (status IN ('planned','implemented','verified','ineffective','superseded')),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ih_control_number UNIQUE (organization_id, control_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_control_org_assessment ON ih_controls(organization_id, assessment_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ih_fit_tests (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        fit_test_number VARCHAR(40) NOT NULL,
        worker_id VARCHAR(100),
        worker_name VARCHAR(200) NOT NULL DEFAULT '',
        respirator_make VARCHAR(120) NOT NULL DEFAULT '',
        respirator_model VARCHAR(120) NOT NULL DEFAULT '',
        respirator_size VARCHAR(40) NOT NULL DEFAULT '',
        test_type VARCHAR(20) NOT NULL DEFAULT 'qualitative_qlft'
          CHECK (test_type IN ('qualitative_qlft','quantitative_qnft')),
        test_date DATE,
        passed BOOLEAN NOT NULL DEFAULT FALSE,
        exercised_factor NUMERIC(10,2) NOT NULL DEFAULT 0,
        medical_clearance BOOLEAN NOT NULL DEFAULT FALSE,
        clearance_expiry DATE,
        next_due_date DATE,
        status VARCHAR(12) NOT NULL DEFAULT 'valid'
          CHECK (status IN ('valid','failed','expired')),
        performed_by VARCHAR(200) NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ih_fit_test_number UNIQUE (organization_id, fit_test_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_fit_org_worker ON ih_fit_tests(organization_id, worker_id, test_date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_fit_org_status ON ih_fit_tests(organization_id, status, clearance_expiry)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ih_incidents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        incident_number VARCHAR(40) NOT NULL,
        worker_id VARCHAR(100),
        worker_name VARCHAR(200) NOT NULL DEFAULT '',
        agent_id UUID NOT NULL REFERENCES ih_agents(id) ON DELETE CASCADE,
        agent_code VARCHAR(40) NOT NULL DEFAULT '',
        agent_name VARCHAR(200) NOT NULL DEFAULT '',
        event_type VARCHAR(20) NOT NULL DEFAULT 'overexposure'
          CHECK (event_type IN ('spill','leak','overexposure','asphyxiation','skin_contact')),
        occurred_at DATE,
        reported_at DATE,
        estimated_dose NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (estimated_dose >= 0),
        dose_unit VARCHAR(40) NOT NULL DEFAULT '',
        medical_followup BOOLEAN NOT NULL DEFAULT FALSE,
        investigation_ref VARCHAR(120) NOT NULL DEFAULT '',
        location VARCHAR(200) NOT NULL DEFAULT '',
        status VARCHAR(20) NOT NULL DEFAULT 'reported'
          CHECK (status IN ('reported','under_investigation','medical_review','closed')),
        notes TEXT NOT NULL DEFAULT '',
        created_by VARCHAR(100),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_ih_incident_number UNIQUE (organization_id, incident_number)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_incident_org_status ON ih_incidents(organization_id, status, occurred_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ih_incident_org_agent ON ih_incidents(organization_id, agent_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS ih_incidents`);
    await runner.query(`DROP TABLE IF EXISTS ih_fit_tests`);
    await runner.query(`DROP TABLE IF EXISTS ih_controls`);
    await runner.query(`DROP TABLE IF EXISTS ih_assessments`);
    await runner.query(`DROP TABLE IF EXISTS ih_samples`);
    await runner.query(`DROP TABLE IF EXISTS ih_sampling_plans`);
    await runner.query(`DROP TABLE IF EXISTS ih_agents`);
  }
}