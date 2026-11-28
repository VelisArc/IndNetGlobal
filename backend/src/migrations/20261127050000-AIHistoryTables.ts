import { MigrationInterface, QueryRunner } from 'typeorm';

export class AIHistoryTables20261127050000 implements MigrationInterface {
  name = 'AIHistoryTables20261127050000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS causal_analyses (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL,
        request JSONB NOT NULL,
        result JSONB NOT NULL,
        status VARCHAR(20) NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_causal_analyses_org_created
        ON causal_analyses (organization_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS ai_workflow_executions (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL,
        workflow_id UUID NOT NULL,
        triggered_by UUID,
        status VARCHAR(20) NOT NULL,
        current_step VARCHAR(200),
        steps_completed INTEGER NOT NULL DEFAULT 0,
        total_steps INTEGER NOT NULL DEFAULT 0,
        input_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        output_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        error_message TEXT,
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_ai_workflow_executions_org_created
        ON ai_workflow_executions (organization_id, started_at DESC);
      CREATE INDEX IF NOT EXISTS idx_ai_workflow_executions_workflow
        ON ai_workflow_executions (workflow_id, started_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS ai_workflow_executions;
      DROP TABLE IF EXISTS causal_analyses;
    `);
  }
}
