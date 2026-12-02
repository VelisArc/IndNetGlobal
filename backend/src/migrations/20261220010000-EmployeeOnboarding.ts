import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Employee Onboarding & Offboarding schema.
 *
 * Tables:
 *   onb_plans           - reusable onboarding plan templates per role/dept
 *   onb_tasks           - checklist tasks belonging to a plan
 *   onb_instances       - per-employee onboarding runs
 *   offb_processes      - offboarding / exit processes
 *   offb_tasks          - exit clearance task checklist
 */
export class EmployeeOnboarding20261220010000 implements MigrationInterface {
  name = 'EmployeeOnboarding20261220010000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS onb_plans (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        plan_code VARCHAR(40) NOT NULL,
        name VARCHAR(200) NOT NULL,
        role VARCHAR(200),
        department VARCHAR(120),
        description TEXT,
        default_duration_days INTEGER NOT NULL DEFAULT 30 CHECK (default_duration_days BETWEEN 1 AND 365),
        status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_onb_plan_code UNIQUE (organization_id, plan_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_plan_org ON onb_plans(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_plan_status ON onb_plans(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS onb_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        task_code VARCHAR(40) NOT NULL,
        plan_id UUID NOT NULL REFERENCES onb_plans(id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        category VARCHAR(40) NOT NULL DEFAULT 'documentation'
          CHECK (category IN ('documentation','provisioning','training','introduction','compliance','equipment')),
        status VARCHAR(30) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','in_progress','completed','skipped','blocked')),
        assignee_id VARCHAR(100),
        assignee_name VARCHAR(200),
        due_date DATE,
        completed_at TIMESTAMPTZ,
        completed_by VARCHAR(100),
        order_index INTEGER NOT NULL DEFAULT 0 CHECK (order_index >= 0),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_onb_task_code UNIQUE (organization_id, task_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_task_org ON onb_tasks(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_task_plan ON onb_tasks(organization_id, plan_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_task_status ON onb_tasks(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS onb_instances (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        instance_code VARCHAR(40) NOT NULL,
        employee_id VARCHAR(100) NOT NULL,
        employee_name VARCHAR(200) NOT NULL,
        plan_id UUID NOT NULL REFERENCES onb_plans(id) ON DELETE RESTRICT,
        status VARCHAR(30) NOT NULL DEFAULT 'started'
          CHECK (status IN ('started','in_progress','completed','paused','cancelled')),
        start_date DATE NOT NULL,
        target_completion_date DATE,
        actual_completion_date DATE,
        buddy_id VARCHAR(100),
        buddy_name VARCHAR(200),
        completion_pct NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (completion_pct BETWEEN 0 AND 100),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_onb_instance_code UNIQUE (organization_id, instance_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_inst_org ON onb_instances(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_inst_emp ON onb_instances(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_onb_inst_status ON onb_instances(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS offb_processes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        process_code VARCHAR(40) NOT NULL,
        employee_id VARCHAR(100) NOT NULL,
        employee_name VARCHAR(200) NOT NULL,
        reason VARCHAR(40) NOT NULL
          CHECK (reason IN ('resignation','termination','retirement','layoff','end_of_contract')),
        status VARCHAR(30) NOT NULL DEFAULT 'initiated'
          CHECK (status IN ('initiated','in_progress','cleared','completed','cancelled')),
        last_working_date DATE NOT NULL,
        notice_period_days INTEGER NOT NULL DEFAULT 0 CHECK (notice_period_days >= 0),
        relieving_date DATE,
        exit_interview_done BOOLEAN NOT NULL DEFAULT FALSE,
        exit_interview_date DATE,
        exit_interviewer_id VARCHAR(100),
        assets_returned BOOLEAN NOT NULL DEFAULT FALSE,
        clearance_certificate BOOLEAN NOT NULL DEFAULT FALSE,
        feedback_summary TEXT,
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_offb_process_code UNIQUE (organization_id, process_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_offb_proc_org ON offb_processes(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_offb_proc_emp ON offb_processes(organization_id, employee_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_offb_proc_status ON offb_processes(organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS offb_tasks (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        task_code VARCHAR(40) NOT NULL,
        process_id UUID NOT NULL REFERENCES offb_processes(id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        category VARCHAR(40) NOT NULL DEFAULT 'clearance',
        status VARCHAR(30) NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending','completed','waived')),
        assignee_id VARCHAR(100),
        assignee_name VARCHAR(200),
        due_date DATE,
        completed_at DATE,
        completed_by VARCHAR(100),
        order_index INTEGER NOT NULL DEFAULT 0 CHECK (order_index >= 0),
        notes TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        CONSTRAINT uq_offb_task_code UNIQUE (organization_id, task_code)
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_offb_task_org ON offb_tasks(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_offb_task_proc ON offb_tasks(organization_id, process_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_offb_task_status ON offb_tasks(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS offb_tasks`);
    await runner.query(`DROP TABLE IF EXISTS offb_processes`);
    await runner.query(`DROP TABLE IF EXISTS onb_instances`);
    await runner.query(`DROP TABLE IF EXISTS onb_tasks`);
    await runner.query(`DROP TABLE IF EXISTS onb_plans`);
  }
}
