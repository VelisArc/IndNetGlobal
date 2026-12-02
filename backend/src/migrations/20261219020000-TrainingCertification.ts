import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Training, Certification & Competency Management.
 *
 * Tables:
 *   training_courses         - governed course catalogue
 *   training_requirements    - role/department mandatory training rules
 *   training_assignments     - per-person obligations and results
 *   training_certificates    - issued certificates with expiry lifecycle
 *   training_skills          - competency matrix entries
 *   training_events          - append-only entity timeline
 */
export class TrainingCertification20261219020000 implements MigrationInterface {
  name = 'TrainingCertification20261219020000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS training_courses (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        code VARCHAR(40) NOT NULL,
        title VARCHAR(200) NOT NULL,
        category VARCHAR(80),
        description TEXT,
        delivery_mode VARCHAR(20) NOT NULL DEFAULT 'online'
          CHECK (delivery_mode IN ('online','classroom','on_the_job','external')),
        duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
        validity_months INTEGER NOT NULL DEFAULT 12 CHECK (validity_months >= 0),
        passing_score NUMERIC(5,2) NOT NULL DEFAULT 70
          CHECK (passing_score >= 0 AND passing_score <= 100),
        mandatory BOOLEAN NOT NULL DEFAULT FALSE,
        status VARCHAR(20) NOT NULL DEFAULT 'draft'
          CHECK (status IN ('draft','active','retired')),
        version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
        department VARCHAR(120),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_training_course_code UNIQUE (organization_id, code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_course_org ON training_courses(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_course_status ON training_courses(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS training_requirements (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        course_id UUID NOT NULL REFERENCES training_courses(id) ON DELETE RESTRICT,
        role VARCHAR(80) NOT NULL,
        department VARCHAR(120),
        mandatory BOOLEAN NOT NULL DEFAULT TRUE,
        recurrence_months INTEGER NOT NULL DEFAULT 12 CHECK (recurrence_months > 0),
        effective_from DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'active'
          CHECK (status IN ('active','inactive')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_req_org ON training_requirements(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_req_role ON training_requirements(organization_id, role)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS training_assignments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        course_id UUID NOT NULL REFERENCES training_courses(id) ON DELETE RESTRICT,
        assignee_type VARCHAR(30) NOT NULL DEFAULT 'employee'
          CHECK (assignee_type IN ('employee','supplier_contact','user')),
        assignee_ref VARCHAR(100) NOT NULL,
        assignee_name VARCHAR(200),
        due_date DATE,
        priority VARCHAR(20) NOT NULL DEFAULT 'normal'
          CHECK (priority IN ('low','normal','high','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'assigned'
          CHECK (status IN ('assigned','in_progress','completed','failed','expired','waived')),
        score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
        attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        certificate_id UUID,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_assign_org ON training_assignments(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_assign_course ON training_assignments(organization_id, course_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_assign_ref ON training_assignments(organization_id, assignee_ref)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_assign_status ON training_assignments(organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_assign_due ON training_assignments(organization_id, due_date)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS training_certificates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        course_id UUID NOT NULL REFERENCES training_courses(id) ON DELETE RESTRICT,
        assignment_id UUID REFERENCES training_assignments(id) ON DELETE SET NULL,
        holder_ref VARCHAR(100) NOT NULL,
        holder_name VARCHAR(200),
        certificate_number VARCHAR(60) NOT NULL,
        issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ,
        status VARCHAR(20) NOT NULL DEFAULT 'valid'
          CHECK (status IN ('valid','expired','revoked')),
        score NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (score >= 0 AND score <= 100),
        issuer VARCHAR(120),
        revoked_at TIMESTAMPTZ,
        revoke_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_training_cert_number UNIQUE (organization_id, certificate_number)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_cert_org ON training_certificates(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_cert_holder ON training_certificates(organization_id, holder_ref)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_cert_status ON training_certificates(organization_id, status)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS training_skills (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        holder_ref VARCHAR(100) NOT NULL,
        holder_name VARCHAR(200),
        skill_code VARCHAR(60) NOT NULL,
        skill_name VARCHAR(200) NOT NULL,
        required_level INTEGER NOT NULL DEFAULT 3 CHECK (required_level >= 0 AND required_level <= 5),
        current_level INTEGER NOT NULL DEFAULT 0 CHECK (current_level >= 0 AND current_level <= 5),
        assessed_at DATE,
        assessor VARCHAR(120),
        evidence TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_training_skill UNIQUE (organization_id, holder_ref, skill_code)
      )
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_skill_org ON training_skills(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_skill_ref ON training_skills(organization_id, holder_ref)`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS training_events (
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
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_event_org ON training_events(organization_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS idx_training_event_entity ON training_events(organization_id, entity_type, entity_id)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS training_events`);
    await runner.query(`DROP TABLE IF EXISTS training_skills`);
    await runner.query(`DROP TABLE IF EXISTS training_certificates`);
    await runner.query(`DROP TABLE IF EXISTS training_assignments`);
    await runner.query(`DROP TABLE IF EXISTS training_requirements`);
    await runner.query(`DROP TABLE IF EXISTS training_courses`);
  }
}
