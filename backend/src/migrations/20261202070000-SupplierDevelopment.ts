import { MigrationInterface, QueryRunner } from 'typeorm';

export class SupplierDevelopment20261202070000 implements MigrationInterface {
  name = 'SupplierDevelopment20261202070000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_dev_programs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        program_name VARCHAR(300) NOT NULL,
        description TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed')),
        start_date DATE,
        end_date DATE,
        goals JSONB DEFAULT '[]',
        budget_allocated NUMERIC(14,2),
        currency VARCHAR(10) NOT NULL DEFAULT 'INR',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdp_org ON supplier_dev_programs(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdp_status ON supplier_dev_programs(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_dev_enrollments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        program_id UUID NOT NULL REFERENCES supplier_dev_programs(id) ON DELETE CASCADE,
        supplier_id VARCHAR(100) NOT NULL,
        supplier_name VARCHAR(300) NOT NULL,
        enrollment_status VARCHAR(20) NOT NULL DEFAULT 'enrolled' CHECK (enrollment_status IN ('enrolled','active','graduated','dropped')),
        enrollment_date DATE,
        expected_graduation DATE,
        actual_graduation DATE,
        baseline_score NUMERIC(5,2),
        current_score NUMERIC(5,2),
        improvement_pct NUMERIC(5,2),
        assigned_mentor_id UUID,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_sde_program_supplier ON supplier_dev_enrollments(program_id, supplier_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sde_program ON supplier_dev_enrollments(program_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sde_status ON supplier_dev_enrollments(enrollment_status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_dev_assessments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        enrollment_id UUID NOT NULL REFERENCES supplier_dev_enrollments(id) ON DELETE CASCADE,
        assessment_type VARCHAR(30) NOT NULL CHECK (assessment_type IN ('baseline','periodic','final','capability_audit')),
        assessment_date DATE NOT NULL,
        assessor_id UUID,
        dimensions JSONB DEFAULT '[]',
        total_score NUMERIC(5,2),
        max_possible NUMERIC(5,2),
        pct_score NUMERIC(5,2),
        recommendations TEXT,
        next_assessment_date DATE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdas_enrollment ON supplier_dev_assessments(enrollment_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdas_date ON supplier_dev_assessments(assessment_date)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_dev_action_plans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        enrollment_id UUID NOT NULL REFERENCES supplier_dev_enrollments(id) ON DELETE CASCADE,
        action_title VARCHAR(300) NOT NULL,
        action_description TEXT,
        priority VARCHAR(10) NOT NULL DEFAULT 'medium' CHECK (priority IN ('critical','high','medium','low')),
        due_date DATE,
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','completed','overdue','cancelled')),
        owner_name VARCHAR(200),
        completion_notes TEXT,
        completed_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdap_enrollment ON supplier_dev_action_plans(enrollment_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdap_status ON supplier_dev_action_plans(status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_dev_trainings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        program_id UUID NOT NULL REFERENCES supplier_dev_programs(id) ON DELETE CASCADE,
        training_title VARCHAR(300) NOT NULL,
        training_type VARCHAR(30) NOT NULL CHECK (training_type IN ('workshop','e_learning','on_site','webinar')),
        delivery_date DATE,
        duration_hours NUMERIC(5,2),
        trainer_name VARCHAR(200),
        materials_url TEXT,
        max_participants INTEGER,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdt_program ON supplier_dev_trainings(program_id)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_dev_training_attendance (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        training_id UUID NOT NULL REFERENCES supplier_dev_trainings(id) ON DELETE CASCADE,
        enrollment_id UUID NOT NULL REFERENCES supplier_dev_enrollments(id) ON DELETE CASCADE,
        attendance_status VARCHAR(20) NOT NULL DEFAULT 'registered' CHECK (attendance_status IN ('registered','attended','absent','completed')),
        completion_score NUMERIC(5,2),
        certificate_url TEXT,
        attended_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_sdta_training_enrollment ON supplier_dev_training_attendance(training_id, enrollment_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdta_training ON supplier_dev_training_attendance(training_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sdta_enrollment ON supplier_dev_training_attendance(enrollment_id)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS supplier_dev_training_attendance`);
    await runner.query(`DROP TABLE IF EXISTS supplier_dev_trainings`);
    await runner.query(`DROP TABLE IF EXISTS supplier_dev_action_plans`);
    await runner.query(`DROP TABLE IF EXISTS supplier_dev_assessments`);
    await runner.query(`DROP TABLE IF EXISTS supplier_dev_enrollments`);
    await runner.query(`DROP TABLE IF EXISTS supplier_dev_programs`);
  }
}
