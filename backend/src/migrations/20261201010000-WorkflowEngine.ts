import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Workflow Engine: workflow definitions, executions, step executions and approvals.
 */
export class WorkflowEngine20261201010000 implements MigrationInterface {
  name = 'WorkflowEngine20261201010000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`CREATE TABLE IF NOT EXISTS workflow_definitions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      name varchar(200) NOT NULL,
      description text,
      status varchar(40) NOT NULL DEFAULT 'draft',
      steps jsonb NOT NULL DEFAULT '[]'::jsonb,
      config jsonb NOT NULL DEFAULT '{}'::jsonb,
      is_default boolean NOT NULL DEFAULT false,
      created_by uuid,
      updated_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_def_org_status" ON workflow_definitions (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_def_org_default" ON workflow_definitions (organization_id, is_default)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS workflow_executions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      definition_id uuid NOT NULL,
      status varchar(40) NOT NULL DEFAULT 'running',
      entity_type varchar(80),
      entity_id varchar(100),
      input jsonb NOT NULL DEFAULT '{}'::jsonb,
      output jsonb NOT NULL DEFAULT '{}'::jsonb,
      step_results jsonb NOT NULL DEFAULT '[]'::jsonb,
      error_message text,
      current_step_index integer NOT NULL DEFAULT 0,
      completed_at timestamp,
      created_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_workflow_exec_def" FOREIGN KEY (definition_id) REFERENCES workflow_definitions(id) ON DELETE CASCADE
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_exec_org_status" ON workflow_executions (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_exec_org_def" ON workflow_executions (organization_id, definition_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_exec_entity" ON workflow_executions (entity_type, entity_id)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS workflow_step_executions (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      execution_id uuid NOT NULL,
      step_index integer NOT NULL,
      step_type varchar(40) NOT NULL,
      step_name varchar(200) NOT NULL,
      status varchar(20) NOT NULL DEFAULT 'pending',
      input jsonb NOT NULL DEFAULT '{}'::jsonb,
      output jsonb NOT NULL DEFAULT '{}'::jsonb,
      error_message text,
      retry_count integer NOT NULL DEFAULT 0,
      started_at timestamp,
      completed_at timestamp,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now(),
      CONSTRAINT "FK_workflow_step_exec" FOREIGN KEY (execution_id) REFERENCES workflow_executions(id) ON DELETE CASCADE
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_step_exec_exec" ON workflow_step_executions (execution_id)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_step_exec_step" ON workflow_step_executions (execution_id, step_index)`,
    );

    await runner.query(`CREATE TABLE IF NOT EXISTS workflow_approvals (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      organization_id varchar NOT NULL,
      execution_id uuid NOT NULL,
      step_index integer NOT NULL,
      approver_role varchar(80) NOT NULL,
      approver_user_id uuid,
      status varchar(20) NOT NULL DEFAULT 'pending',
      comments text,
      decided_at timestamp,
      decided_by uuid,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_approval_org_status" ON workflow_approvals (organization_id, status)`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_approval_exec" ON workflow_approvals (execution_id, step_index)`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query('DROP TABLE IF EXISTS workflow_approvals');
    await runner.query('DROP TABLE IF EXISTS workflow_step_executions');
    await runner.query('DROP TABLE IF EXISTS workflow_executions');
    await runner.query('DROP TABLE IF EXISTS workflow_definitions');
  }
}
