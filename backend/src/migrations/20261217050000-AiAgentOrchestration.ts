import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Generated from entity metadata by scripts/generate-migration.cjs.
 * Additive and reversible; PostgreSQL only (SQLite dev boots rely on synchronise).
 *   ai_agent_analytics                 AiAgentAnalytics
 *   ai_agent_conversations             AiAgentConversation
 *   ai_agent_execution_artifacts       AiAgentExecutionArtifact
 *   ai_agent_execution_steps           AiAgentExecutionStep
 *   ai_agent_executions                AiAgentExecution
 *   ai_agent_memories                  AiAgentMemory
 *   ai_agent_messages                  AiAgentMessage
 *   ai_agent_templates                 AiAgentTemplate
 *   ai_agent_tools                     AiAgentTool
 *   ai_agent_workflow_executions       AiAgentWorkflowExecution
 *   ai_agent_workflows                 AiAgentWorkflow
 *   ai_agents                          AiAgent
 */
export class AiAgentOrchestration20261217050000 implements MigrationInterface {
  name = 'AiAgentOrchestration20261217050000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_analytics (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        date DATE NOT NULL,
        execution_count INTEGER NOT NULL DEFAULT 0,
        success_count INTEGER NOT NULL DEFAULT 0,
        error_count INTEGER NOT NULL DEFAULT 0,
        average_execution_time_ms NUMERIC(12,2) NOT NULL DEFAULT 0,
        total_cost_usd NUMERIC(12,4) NOT NULL DEFAULT 0,
        total_tokens TEXT NOT NULL DEFAULT 0,
        unique_users INTEGER NOT NULL DEFAULT 0,
        unique_conversations INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_ai_agent_analytics_agent_date" ON ai_agent_analytics (agent_id, date)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_analytics_org_date" ON ai_agent_analytics (organization_id, date)`);
    await runner.query(`ALTER TABLE ai_agent_analytics DROP CONSTRAINT IF EXISTS "FK_ai_agent_analytics_agent_id"`);
    await runner.query(`ALTER TABLE ai_agent_analytics ADD CONSTRAINT "FK_ai_agent_analytics_agent_id" FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_conversations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        agent_id UUID,
        user_id UUID NOT NULL,
        title VARCHAR(255),
        context JSONB NOT NULL,
        metadata JSONB NOT NULL,
        message_count INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        total_cost_usd NUMERIC(12,4) NOT NULL DEFAULT 0,
        last_message_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_conversations_org_status" ON ai_agent_conversations (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_conversations_user_status" ON ai_agent_conversations (user_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_conversations_agent_status" ON ai_agent_conversations (agent_id, status)`);
    await runner.query(`ALTER TABLE ai_agent_conversations DROP CONSTRAINT IF EXISTS "FK_ai_agent_conversations_agent_id"`);
    await runner.query(`ALTER TABLE ai_agent_conversations ADD CONSTRAINT "FK_ai_agent_conversations_agent_id" FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_execution_artifacts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        execution_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        url TEXT NOT NULL,
        size_bytes TEXT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_execution_artifacts_execution_id_type" ON ai_agent_execution_artifacts (execution_id, type)`);
    await runner.query(`ALTER TABLE ai_agent_execution_artifacts DROP CONSTRAINT IF EXISTS "FK_ai_agent_execution_artifacts_execution_id"`);
    await runner.query(`ALTER TABLE ai_agent_execution_artifacts ADD CONSTRAINT "FK_ai_agent_execution_artifacts_execution_id" FOREIGN KEY (execution_id) REFERENCES ai_agent_executions(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_execution_steps (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        execution_id UUID NOT NULL,
        sequence INTEGER NOT NULL,
        name VARCHAR(255) NOT NULL,
        input JSONB NOT NULL,
        output JSONB,
        error TEXT,
        metadata JSONB NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_execution_steps_execution_id_sequence" ON ai_agent_execution_steps (execution_id, sequence)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_execution_steps_execution_id_status" ON ai_agent_execution_steps (execution_id, status)`);
    await runner.query(`ALTER TABLE ai_agent_execution_steps DROP CONSTRAINT IF EXISTS "FK_ai_agent_execution_steps_execution_id"`);
    await runner.query(`ALTER TABLE ai_agent_execution_steps ADD CONSTRAINT "FK_ai_agent_execution_steps_execution_id" FOREIGN KEY (execution_id) REFERENCES ai_agent_executions(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_executions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        triggered_by_id UUID,
        error JSONB,
        conversation_id TEXT,
        workflow_id TEXT,
        intermediate_steps JSONB,
        tool_calls JSONB,
        execution_time_ms INTEGER NOT NULL DEFAULT 0,
        cost_usd NUMERIC(12,4) NOT NULL DEFAULT 0,
        parent_execution_id UUID,
        correlation_id TEXT,
        tags JSONB NOT NULL DEFAULT '[]'::jsonb,
        metadata JSONB NOT NULL,
        started_at TEXT,
        completed_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_executions_agent_id_status" ON ai_agent_executions (agent_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_executions_organization_id_status" ON ai_agent_executions (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_executions_triggered_by_id_created_at" ON ai_agent_executions (triggered_by_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_executions_correlation_id" ON ai_agent_executions (correlation_id)`);
    await runner.query(`ALTER TABLE ai_agent_executions DROP CONSTRAINT IF EXISTS "FK_ai_agent_executions_agent_id"`);
    await runner.query(`ALTER TABLE ai_agent_executions ADD CONSTRAINT "FK_ai_agent_executions_agent_id" FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON DELETE CASCADE`);
    await runner.query(`ALTER TABLE ai_agent_executions DROP CONSTRAINT IF EXISTS "FK_ai_agent_executions_parent_execution_id"`);
    await runner.query(`ALTER TABLE ai_agent_executions ADD CONSTRAINT "FK_ai_agent_executions_parent_execution_id" FOREIGN KEY (parent_execution_id) REFERENCES ai_agent_executions(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_memories (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id UUID NOT NULL,
        organization_id UUID NOT NULL,
        user_id UUID,
        key VARCHAR(512) NOT NULL,
        value TEXT NOT NULL,
        content JSONB,
        embedding JSONB,
        importance INTEGER NOT NULL DEFAULT 1,
        access_count INTEGER NOT NULL DEFAULT 0,
        last_accessed_at TEXT,
        expires_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_memories_agent_id_type" ON ai_agent_memories (agent_id, type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_memories_organization_id_scope" ON ai_agent_memories (organization_id, scope)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_memories_user_id_scope" ON ai_agent_memories (user_id, scope)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_agent_memories_key_scope" ON ai_agent_memories (key, scope)`);
    await runner.query(`ALTER TABLE ai_agent_memories DROP CONSTRAINT IF EXISTS "FK_ai_agent_memories_agent_id"`);
    await runner.query(`ALTER TABLE ai_agent_memories ADD CONSTRAINT "FK_ai_agent_memories_agent_id" FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_messages (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        conversation_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        content TEXT NOT NULL,
        tool_calls JSONB,
        tool_results JSONB,
        metadata JSONB NOT NULL,
        token_count INTEGER,
        cost_usd NUMERIC(12,4) NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_messages_conversation_created" ON ai_agent_messages (conversation_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_messages_org_created" ON ai_agent_messages (organization_id, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_templates (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        created_by_id UUID,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        category VARCHAR(100) NOT NULL,
        configuration JSONB NOT NULL,
        default_tools JSONB,
        default_memory_config JSONB NOT NULL,
        default_guardrails JSONB NOT NULL,
        is_public BOOLEAN NOT NULL DEFAULT false,
        usage_count INTEGER NOT NULL DEFAULT 0,
        rating NUMERIC(3,2) NOT NULL DEFAULT 0,
        review_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_templates_org_public" ON ai_agent_templates (organization_id, is_public)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_templates_category" ON ai_agent_templates (category)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_tools (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id UUID NOT NULL,
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        configuration JSONB NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT true,
        usage_count INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_tools_agent_id_status" ON ai_agent_tools (agent_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agent_tools_organization_id_type" ON ai_agent_tools (organization_id, type)`);
    await runner.query(`ALTER TABLE ai_agent_tools DROP CONSTRAINT IF EXISTS "FK_ai_agent_tools_agent_id"`);
    await runner.query(`ALTER TABLE ai_agent_tools ADD CONSTRAINT "FK_ai_agent_tools_agent_id" FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_workflow_executions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        workflow_id UUID NOT NULL,
        organization_id TEXT NOT NULL,
        input JSONB NOT NULL,
        variables JSONB,
        output JSONB,
        step_outputs JSONB,
        error JSONB,
        execution_time_ms INTEGER NOT NULL DEFAULT 0,
        cost_usd NUMERIC(12,4) NOT NULL DEFAULT 0,
        started_at TEXT,
        completed_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_workflow_executions_workflow_status" ON ai_agent_workflow_executions (workflow_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_workflow_executions_org_status" ON ai_agent_workflow_executions (organization_id, status)`);
    await runner.query(`ALTER TABLE ai_agent_workflow_executions DROP CONSTRAINT IF EXISTS "FK_ai_agent_workflow_executions_workflow_id"`);
    await runner.query(`ALTER TABLE ai_agent_workflow_executions ADD CONSTRAINT "FK_ai_agent_workflow_executions_workflow_id" FOREIGN KEY (workflow_id) REFERENCES ai_agent_workflows(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_workflows (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        agent_id UUID NOT NULL,
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        variables JSONB NOT NULL,
        triggers JSONB NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        execution_count INTEGER NOT NULL DEFAULT 0,
        success_count INTEGER NOT NULL DEFAULT 0,
        last_executed_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_workflows_agent_status" ON ai_agent_workflows (agent_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "idx_ai_agent_workflows_org_status" ON ai_agent_workflows (organization_id, status)`);
    await runner.query(`ALTER TABLE ai_agent_workflows DROP CONSTRAINT IF EXISTS "FK_ai_agent_workflows_agent_id"`);
    await runner.query(`ALTER TABLE ai_agent_workflows ADD CONSTRAINT "FK_ai_agent_workflows_agent_id" FOREIGN KEY (agent_id) REFERENCES ai_agents(id) ON DELETE CASCADE`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_agents (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        created_by_id UUID,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,
        version INTEGER NOT NULL DEFAULT 1,
        system_prompt JSONB NOT NULL,
        model_config JSONB NOT NULL,
        memory_config JSONB NOT NULL,
        metadata JSONB NOT NULL,
        execution_count INTEGER NOT NULL DEFAULT 0,
        success_count INTEGER NOT NULL DEFAULT 0,
        error_count INTEGER NOT NULL DEFAULT 0,
        average_execution_time_ms INTEGER NOT NULL DEFAULT 0,
        total_cost_usd NUMERIC(12,4) NOT NULL DEFAULT 0,
        last_executed_at TEXT,
        deleted_at TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agents_organization_id_status" ON ai_agents (organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS "IDX_ai_agents_organization_id_type" ON ai_agents (organization_id, type)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS ai_agents`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_workflows`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_workflow_executions`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_tools`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_templates`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_messages`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_memories`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_executions`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_execution_steps`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_execution_artifacts`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_conversations`);
    await runner.query(`DROP TABLE IF EXISTS ai_agent_analytics`);
  }
}
