import { MigrationInterface, QueryRunner } from 'typeorm';

export class WorkflowEngine20261204000000 implements MigrationInterface {
  name = 'WorkflowEngine20261204000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_definitions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','inactive','archived')),
        trigger_type VARCHAR(20) NOT NULL CHECK (trigger_type IN ('event','cron','manual')),
        trigger_event VARCHAR(100),
        cron_expression VARCHAR(100),
        definition JSONB NOT NULL DEFAULT '{}',
        version INTEGER NOT NULL DEFAULT 0,
        is_default BOOLEAN NOT NULL DEFAULT false,
        created_by UUID,
        updated_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_def_org_status ON workflow_definitions(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_def_trigger ON workflow_definitions(organization_id, trigger_type)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_executions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        definition_id UUID NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','completed','failed','cancelled','timeout')),
        input JSONB,
        output JSONB,
        current_step_index INTEGER NOT NULL DEFAULT 0,
        total_steps INTEGER NOT NULL DEFAULT 0,
        completed_steps INTEGER NOT NULL DEFAULT 0,
        failed_steps INTEGER NOT NULL DEFAULT 0,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        error_message TEXT,
        triggered_by UUID,
        context JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_exec_org_status ON workflow_executions(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_exec_def ON workflow_executions(definition_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_steps (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        execution_id UUID NOT NULL,
        step_index INTEGER NOT NULL,
        step_name VARCHAR(100) NOT NULL,
        step_type VARCHAR(20) NOT NULL CHECK (step_type IN ('action','condition','approval','delay','parallel')),
        status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','completed','failed','skipped','waiting_approval','approved','rejected')),
        config JSONB,
        input JSONB,
        output JSONB,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        error_message TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 0,
        approved_at TIMESTAMPTZ,
        approved_by UUID,
        approval_comment TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_steps_exec ON workflow_steps(execution_id, step_index)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_wf_steps_org_status ON workflow_steps(organization_id, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS workflow_steps`);
    await runner.query(`DROP TABLE IF EXISTS workflow_executions`);
    await runner.query(`DROP TABLE IF EXISTS workflow_definitions`);
  }
}
