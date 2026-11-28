import { MigrationInterface, QueryRunner } from 'typeorm';

export class LLMAgentTables20261127060000 implements MigrationInterface {
  name = 'LLMAgentTables20261127060000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS llm_agents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        created_by UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        description TEXT,
        type VARCHAR(50) NOT NULL DEFAULT 'custom',
        status VARCHAR(50) NOT NULL DEFAULT 'draft',
        is_template BOOLEAN NOT NULL DEFAULT FALSE,
        is_public BOOLEAN NOT NULL DEFAULT FALSE,
        system_prompt TEXT NOT NULL DEFAULT '{"template":"","variables":{}}',
        tools TEXT,
        tool_config TEXT,
        provider VARCHAR(50) NOT NULL DEFAULT 'openai',
        model VARCHAR(100) NOT NULL DEFAULT 'gpt-4o-mini',
        temperature REAL NOT NULL DEFAULT 0.7,
        max_tokens INTEGER NOT NULL DEFAULT 4096,
        top_p REAL NOT NULL DEFAULT 1.0,
        max_iterations INTEGER NOT NULL DEFAULT 10,
        max_tool_calls INTEGER NOT NULL DEFAULT 5,
        enable_memory BOOLEAN NOT NULL DEFAULT TRUE,
        memory_window INTEGER NOT NULL DEFAULT 10,
        memory_config TEXT,
        guardrails TEXT,
        examples TEXT,
        total_conversations INTEGER NOT NULL DEFAULT 0,
        total_messages INTEGER NOT NULL DEFAULT 0,
        total_tokens INTEGER NOT NULL DEFAULT 0,
        total_cost_usd DECIMAL(12,6) NOT NULL DEFAULT 0,
        last_used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_llm_agents_org_type ON llm_agents (organization_id, type);
      CREATE INDEX IF NOT EXISTS idx_llm_agents_org_status ON llm_agents (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_llm_agents_template ON llm_agents (is_template);

      CREATE TABLE IF NOT EXISTS llm_agent_executions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        agent_id UUID NOT NULL REFERENCES llm_agents(id) ON DELETE CASCADE,
        organization_id UUID NOT NULL,
        triggered_by UUID,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        input JSONB NOT NULL DEFAULT '{}'::jsonb,
        output JSONB NOT NULL DEFAULT '{}'::jsonb,
        context JSONB NOT NULL DEFAULT '{}'::jsonb,
        steps JSONB NOT NULL DEFAULT '[]'::jsonb,
        current_step INTEGER NOT NULL DEFAULT 0,
        total_steps INTEGER NOT NULL DEFAULT 0,
        iterations INTEGER NOT NULL DEFAULT 0,
        tokens_used BIGINT NOT NULL DEFAULT 0,
        cost_usd DECIMAL(10,4) NOT NULL DEFAULT 0,
        error TEXT,
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_llm_agent_executions_org_created
        ON llm_agent_executions (organization_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_llm_agent_executions_agent_status
        ON llm_agent_executions (agent_id, status);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS llm_agent_executions; DROP TABLE IF EXISTS llm_agents;`);
  }
}
