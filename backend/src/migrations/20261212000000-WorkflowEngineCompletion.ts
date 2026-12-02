import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Workflow engine completion.
 *
 * The module used to ship two parallel implementations. This migration
 * creates the tables of the graph engine (`workflows`, `workflow_versions`,
 * `workflow_nodes`, `workflow_edges`, `node_executions`, `workflow_tasks`,
 * `workflow_task_comments`, `workflow_task_attachments`, `workflow_schedules`)
 * and aligns the tables that already existed with the single canonical
 * entity set:
 *
 *  - `workflow_executions` becomes the one shared execution ledger (the
 *    `definition_id` becomes nullable and the graph columns are added);
 *  - `workflow_steps` becomes the one canonical per-step ledger;
 *  - `workflow_step_executions` (the second, competing step ledger) is
 *    dropped - it was never reachable because the module was quarantined;
 *  - every JSON payload is stored as `text` so the entities can use
 *    `simple-json` and stay compatible with the SQLite development database.
 */
export class WorkflowEngineCompletion20261212000000 implements MigrationInterface {
  name = 'WorkflowEngineCompletion20261212000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // -------------------------------------------------------------------------
    // Graph engine tables
    // -------------------------------------------------------------------------

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflows (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(255) NOT NULL,
        description text,
        category varchar(100),
        version varchar(50) NOT NULL DEFAULT '1.0.0',
        status varchar(40) NOT NULL DEFAULT 'draft',
        trigger_type varchar(40) NOT NULL DEFAULT 'manual',
        trigger_config text,
        variables text,
        ui_schema text,
        definition text NOT NULL DEFAULT '{}',
        compiled_definition text,
        timeout_seconds integer NOT NULL DEFAULT 3600,
        max_retries integer NOT NULL DEFAULT 3,
        retry_policy text,
        enable_persistence boolean NOT NULL DEFAULT true,
        enable_concurrency_control boolean NOT NULL DEFAULT false,
        max_concurrent_executions integer NOT NULL DEFAULT 1,
        tags text,
        published_at timestamp without time zone,
        last_executed_at timestamp without time zone,
        execution_count integer NOT NULL DEFAULT 0,
        success_count integer NOT NULL DEFAULT 0,
        failure_count integer NOT NULL DEFAULT 0,
        created_by uuid,
        updated_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_workflows_status"
          CHECK (status IN ('draft','active','paused','deprecated','archived'))
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflows_org_status" ON workflows (organization_id, status);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflows_org_category" ON workflows (organization_id, category);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_versions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        workflow_id uuid,
        definition_id uuid,
        version varchar(50) NOT NULL,
        definition text NOT NULL DEFAULT '{}',
        compiled_definition text,
        changelog text,
        created_by uuid,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_versions_workflow" ON workflow_versions (workflow_id, version);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_versions_definition" ON workflow_versions (definition_id, version);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_nodes (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        workflow_id uuid NOT NULL,
        node_id varchar(100) NOT NULL,
        name varchar(255) NOT NULL,
        type varchar(40) NOT NULL,
        config text,
        ui_position text,
        input_schema text,
        output_schema text,
        retry_policy text,
        timeout_policy text,
        error_handler text,
        order_index integer NOT NULL DEFAULT 0,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_workflow_nodes_type" CHECK (type IN (
          'start','end','task','condition','parallel','merge','delay',
          'human_task','script','api_call','webhook','sub_workflow','loop',
          'switch','error_handler'
        ))
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_nodes_workflow" ON workflow_nodes (workflow_id, node_id);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_edges (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        workflow_id uuid NOT NULL,
        source_node_id uuid NOT NULL,
        source_port varchar(100) NOT NULL DEFAULT 'default',
        target_node_id uuid NOT NULL,
        target_port varchar(100) NOT NULL DEFAULT 'default',
        condition text,
        ui_path text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_edges_workflow" ON workflow_edges (workflow_id);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_edges_nodes" ON workflow_edges (source_node_id, target_node_id);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS node_executions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        execution_id uuid NOT NULL,
        node_id varchar(100) NOT NULL,
        node_name varchar(255) NOT NULL,
        node_type varchar(40) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'pending',
        input_data text,
        output_data text,
        error_message text,
        error_details text,
        started_at timestamp without time zone,
        completed_at timestamp without time zone,
        duration_ms integer,
        retry_count integer NOT NULL DEFAULT 0,
        metadata text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_node_executions_status"
          CHECK (status IN ('pending','running','waiting','completed','failed','skipped'))
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_node_executions_execution" ON node_executions (execution_id, node_id);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_node_executions_execution_status" ON node_executions (execution_id, status);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_tasks (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        execution_id uuid NOT NULL,
        node_id varchar(100) NOT NULL,
        name varchar(255) NOT NULL,
        description text,
        status varchar(40) NOT NULL DEFAULT 'pending',
        form_schema text,
        form_data text,
        result_data text,
        priority varchar(20) NOT NULL DEFAULT 'normal',
        assignee_id uuid,
        created_by uuid,
        due_date timestamp without time zone,
        claimed_at timestamp without time zone,
        completed_at timestamp without time zone,
        rejection_reason text,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW(),
        CONSTRAINT "CHK_workflow_tasks_status"
          CHECK (status IN ('pending','assigned','in_progress','completed','rejected','escalated','expired'))
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_tasks_execution" ON workflow_tasks (execution_id, status);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_tasks_assignee" ON workflow_tasks (assignee_id, status);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_tasks_org_status" ON workflow_tasks (organization_id, status);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_tasks_due" ON workflow_tasks (due_date);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_task_comments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        task_id uuid NOT NULL,
        content text NOT NULL,
        author_id uuid NOT NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_task_comments_task" ON workflow_task_comments (task_id, created_at);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_task_attachments (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        task_id uuid NOT NULL,
        file_name varchar(255) NOT NULL,
        file_url varchar(500) NOT NULL,
        mime_type varchar(100) NOT NULL,
        file_size bigint NOT NULL,
        uploaded_by_id uuid NOT NULL,
        created_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_task_attachments_task" ON workflow_task_attachments (task_id);`,
    );

    await runner.query(`
      CREATE TABLE IF NOT EXISTS workflow_schedules (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        workflow_id uuid NOT NULL,
        name varchar(100) NOT NULL,
        cron_expression varchar(100) NOT NULL,
        trigger_config text,
        input_data text,
        is_active boolean NOT NULL DEFAULT true,
        last_run_at timestamp without time zone,
        next_run_at timestamp without time zone,
        run_count integer NOT NULL DEFAULT 0,
        created_at timestamp without time zone NOT NULL DEFAULT NOW(),
        updated_at timestamp without time zone NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_schedules_workflow" ON workflow_schedules (workflow_id, is_active);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_schedules_next_run" ON workflow_schedules (next_run_at);`,
    );

    // -------------------------------------------------------------------------
    // Align the pre-existing tables with the canonical entities
    // -------------------------------------------------------------------------

    await runner.query(
      `ALTER TABLE workflow_definitions ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;`,
    );
    await runner.query(
      `ALTER TABLE workflow_definitions ALTER COLUMN steps TYPE text USING steps::text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_definitions ALTER COLUMN config TYPE text USING config::text;`,
    );

    await runner.query(
      `ALTER TABLE workflow_executions ALTER COLUMN definition_id DROP NOT NULL;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS workflow_id uuid;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS workflow_version varchar(50);`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS trigger varchar(40) NOT NULL DEFAULT 'manual';`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS variables text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS context text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS correlation_id varchar(255);`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS triggered_by varchar(100);`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS initiated_by uuid;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS parent_execution_id uuid;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS error_details text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS started_at timestamp without time zone;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS duration_ms integer;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS retry_count integer NOT NULL DEFAULT 0;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS step_count integer NOT NULL DEFAULT 0;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS completed_step_count integer NOT NULL DEFAULT 0;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ADD COLUMN IF NOT EXISTS failed_step_count integer NOT NULL DEFAULT 0;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ALTER COLUMN status SET DEFAULT 'pending';`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ALTER COLUMN input TYPE text USING input::text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ALTER COLUMN output TYPE text USING output::text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions ALTER COLUMN step_results TYPE text USING step_results::text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP CONSTRAINT IF EXISTS workflow_executions_status_check;`,
    );
    await runner.query(`
      ALTER TABLE workflow_executions
        ADD CONSTRAINT "CHK_workflow_executions_status"
        CHECK (status IN ('pending','running','waiting','completed','failed','cancelled'));
    `);
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_executions_workflow" ON workflow_executions (workflow_id, status);`,
    );
    await runner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_workflow_executions_org_created" ON workflow_executions (organization_id, created_at);`,
    );

    await runner.query(
      `ALTER TABLE workflow_steps ADD COLUMN IF NOT EXISTS definition_step_id varchar(100);`,
    );
    await runner.query(
      `ALTER TABLE workflow_steps DROP CONSTRAINT IF EXISTS workflow_steps_status_check;`,
    );
    await runner.query(
      `ALTER TABLE workflow_steps DROP CONSTRAINT IF EXISTS workflow_steps_step_type_check;`,
    );
    await runner.query(`
      ALTER TABLE workflow_steps
        ADD CONSTRAINT "CHK_workflow_steps_status"
        CHECK (status IN ('pending','running','waiting_approval','approved','rejected','completed','failed','skipped','cancelled'));
    `);
    await runner.query(
      `ALTER TABLE workflow_steps ALTER COLUMN config TYPE text USING config::text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_steps ALTER COLUMN input TYPE text USING input::text;`,
    );
    await runner.query(
      `ALTER TABLE workflow_steps ALTER COLUMN output TYPE text USING output::text;`,
    );

    await runner.query(
      `ALTER TABLE workflow_approvals ADD COLUMN IF NOT EXISTS step_name varchar(100);`,
    );
    await runner.query(
      `ALTER TABLE workflow_approvals ADD COLUMN IF NOT EXISTS delegated_to_user_id uuid;`,
    );
    await runner.query(
      `ALTER TABLE workflow_approvals DROP CONSTRAINT IF EXISTS workflow_approvals_status_check;`,
    );
    await runner.query(`
      ALTER TABLE workflow_approvals
        ADD CONSTRAINT "CHK_workflow_approvals_status"
        CHECK (status IN ('pending','approved','rejected','delegated'));
    `);

    // The second, competing step ledger is superseded by `workflow_steps`.
    await runner.query(`DROP TABLE IF EXISTS workflow_step_executions;`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`DROP TABLE IF EXISTS workflow_task_attachments;`);
    await runner.query(`DROP TABLE IF EXISTS workflow_task_comments;`);
    await runner.query(`DROP TABLE IF EXISTS workflow_tasks;`);
    await runner.query(`DROP TABLE IF EXISTS node_executions;`);
    await runner.query(`DROP TABLE IF EXISTS workflow_edges;`);
    await runner.query(`DROP TABLE IF EXISTS workflow_nodes;`);
    await runner.query(`DROP TABLE IF EXISTS workflow_versions;`);
    await runner.query(`DROP TABLE IF EXISTS workflow_schedules;`);
    await runner.query(`DROP TABLE IF EXISTS workflows;`);

    await runner.query(
      `ALTER TABLE workflow_approvals DROP CONSTRAINT IF EXISTS "CHK_workflow_approvals_status";`,
    );
    await runner.query(
      `ALTER TABLE workflow_approvals DROP COLUMN IF EXISTS step_name;`,
    );
    await runner.query(
      `ALTER TABLE workflow_approvals DROP COLUMN IF EXISTS delegated_to_user_id;`,
    );

    await runner.query(
      `ALTER TABLE workflow_steps DROP CONSTRAINT IF EXISTS "CHK_workflow_steps_status";`,
    );
    await runner.query(
      `ALTER TABLE workflow_steps DROP COLUMN IF EXISTS definition_step_id;`,
    );

    await runner.query(
      `ALTER TABLE workflow_executions DROP CONSTRAINT IF EXISTS "CHK_workflow_executions_status";`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS workflow_id;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS workflow_version;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS trigger;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS variables;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS context;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS correlation_id;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS triggered_by;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS initiated_by;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS parent_execution_id;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS error_details;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS started_at;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS duration_ms;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS retry_count;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS step_count;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS completed_step_count;`,
    );
    await runner.query(
      `ALTER TABLE workflow_executions DROP COLUMN IF EXISTS failed_step_count;`,
    );

    await runner.query(
      `ALTER TABLE workflow_definitions DROP COLUMN IF EXISTS version;`,
    );
  }
}
