import { MigrationInterface, QueryRunner } from 'typeorm';

export class AIEntities20261127000000 implements MigrationInterface {
  name = 'AIEntities20261127000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Knowledge Base tables
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS knowledge_bases (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        type VARCHAR(50) NOT NULL DEFAULT 'documents',
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        configuration JSONB NOT NULL DEFAULT '{}',
        metadata JSONB NOT NULL DEFAULT '{}',
        document_count INTEGER NOT NULL DEFAULT 0,
        total_chunks BIGINT NOT NULL DEFAULT 0,
        total_tokens BIGINT NOT NULL DEFAULT 0,
        last_indexed_at TIMESTAMP WITH TIME ZONE,
        last_error TEXT,
        query_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_knowledge_bases_org_status
      ON knowledge_bases (organization_id, status);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_knowledge_bases_org_type
      ON knowledge_bases (organization_id, type);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS knowledge_base_documents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        knowledge_base_id UUID NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
        organization_id UUID NOT NULL,
        title VARCHAR(500) NOT NULL,
        description TEXT,
        source_type VARCHAR(50) NOT NULL DEFAULT 'upload',
        source_url VARCHAR(500),
        source_id VARCHAR(100),
        file_name VARCHAR(100),
        mime_type VARCHAR(100),
        file_size BIGINT,
        content_hash VARCHAR(64),
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        metadata JSONB NOT NULL DEFAULT '{}',
        chunk_count INTEGER NOT NULL DEFAULT 0,
        token_count INTEGER NOT NULL DEFAULT 0,
        processing_error TEXT,
        processed_at TIMESTAMP WITH TIME ZONE,
        version INTEGER NOT NULL DEFAULT 1,
        previous_version_id UUID,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_kb_docs_kb_status
      ON knowledge_base_documents (knowledge_base_id, status);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_kb_docs_org_status
      ON knowledge_base_documents (organization_id, status);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS knowledge_base_chunks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        knowledge_base_id UUID NOT NULL,
        document_id UUID NOT NULL REFERENCES knowledge_base_documents(id) ON DELETE CASCADE,
        organization_id UUID NOT NULL,
        chunk_index INTEGER NOT NULL,
        content TEXT NOT NULL,
        token_count INTEGER NOT NULL DEFAULT 0,
        embedding_model VARCHAR(100),
        embedding JSONB,
        metadata JSONB NOT NULL DEFAULT '{}',
        section_title VARCHAR(100),
        section_path VARCHAR(100),
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_kb_chunks_doc_idx
      ON knowledge_base_chunks (document_id, chunk_index);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_kb_chunks_kb_model
      ON knowledge_base_chunks (knowledge_base_id, embedding_model);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_kb_chunks_org
      ON knowledge_base_chunks (organization_id);
    `);

    // AI Agent tables
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ai_agents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        type VARCHAR(50) NOT NULL DEFAULT 'custom',
        status VARCHAR(50) NOT NULL DEFAULT 'inactive',
        trigger_type VARCHAR(50) NOT NULL DEFAULT 'manual',
        trigger_config JSONB NOT NULL DEFAULT '{}',
        configuration JSONB NOT NULL DEFAULT '{}',
        capabilities JSONB NOT NULL DEFAULT '{}',
        goals JSONB NOT NULL DEFAULT '{}',
        constraints JSONB NOT NULL DEFAULT '{}',
        tools JSONB NOT NULL DEFAULT '{}',
        llm_model VARCHAR(100),
        llm_provider VARCHAR(100),
        llm_parameters JSONB NOT NULL DEFAULT '{}',
        system_prompt TEXT,
        max_iterations INTEGER NOT NULL DEFAULT 10,
        timeout_seconds INTEGER NOT NULL DEFAULT 300,
        requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
        approval_config JSONB NOT NULL DEFAULT '{}',
        execution_count INTEGER NOT NULL DEFAULT 0,
        success_count INTEGER NOT NULL DEFAULT 0,
        failure_count INTEGER NOT NULL DEFAULT 0,
        last_executed_at TIMESTAMP WITH TIME ZONE,
        last_error TEXT,
        metrics JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agents_org_status
      ON ai_agents (organization_id, status);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agents_org_type
      ON ai_agents (organization_id, type);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agents_org_trigger
      ON ai_agents (organization_id, trigger_type);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_steps (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
        execution_id UUID,
        step_id VARCHAR(100) NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        step_type VARCHAR(50) NOT NULL DEFAULT 'llm_call',
        order_index INTEGER NOT NULL DEFAULT 0,
        config JSONB NOT NULL DEFAULT '{}',
        input_mapping JSONB NOT NULL DEFAULT '{}',
        output_mapping JSONB NOT NULL DEFAULT '{}',
        conditions JSONB NOT NULL DEFAULT '{}',
        depends_on JSONB NOT NULL DEFAULT '[]',
        is_parallel BOOLEAN NOT NULL DEFAULT FALSE,
        parallel_group_id VARCHAR(100),
        max_retries INTEGER NOT NULL DEFAULT 1,
        timeout_seconds INTEGER NOT NULL DEFAULT 30,
        continue_on_failure BOOLEAN NOT NULL DEFAULT FALSE,
        fallback_config JSONB NOT NULL DEFAULT '{}',
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agent_steps_agent_order
      ON ai_agent_steps (agent_id, order_index);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agent_steps_execution
      ON ai_agent_steps (execution_id, step_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ai_agent_executions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        agent_id UUID NOT NULL REFERENCES ai_agents(id) ON DELETE CASCADE,
        organization_id UUID NOT NULL,
        triggered_by UUID,
        trigger_type VARCHAR(50) NOT NULL DEFAULT 'manual',
        trigger_data JSONB NOT NULL DEFAULT '{}',
        input JSONB NOT NULL DEFAULT '{}',
        output JSONB NOT NULL DEFAULT '{}',
        context JSONB NOT NULL DEFAULT '{}',
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        steps JSONB NOT NULL DEFAULT '[]',
        current_step INTEGER NOT NULL DEFAULT 0,
        total_steps INTEGER NOT NULL DEFAULT 0,
        iterations INTEGER NOT NULL DEFAULT 0,
        tokens_used BIGINT NOT NULL DEFAULT 0,
        cost_usd DECIMAL(10,4) NOT NULL DEFAULT 0,
        error TEXT,
        error_details JSONB NOT NULL DEFAULT '{}',
        started_at TIMESTAMP WITH TIME ZONE,
        completed_at TIMESTAMP WITH TIME ZONE,
        approved_by UUID,
        approved_at TIMESTAMP WITH TIME ZONE,
        approval_notes TEXT,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agent_executions_agent_status
      ON ai_agent_executions (agent_id, status);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agent_executions_org_status
      ON ai_agent_executions (organization_id, status);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agent_executions_triggered_by
      ON ai_agent_executions (triggered_by, created_at);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_ai_agent_executions_created
      ON ai_agent_executions (created_at);
    `);

    // Enable pgvector extension for vector similarity search
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS vector;`);

    // Add vector column to knowledge_base_chunks if not exists
    await queryRunner.query(`
      ALTER TABLE knowledge_base_chunks
      ADD COLUMN IF NOT EXISTS embedding_vector vector(1536);
    `);

    // Create HNSW index for vector similarity search
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_kb_chunks_embedding_hnsw
      ON knowledge_base_chunks
      USING hnsw (embedding_vector vector_cosine_ops)
      WITH (m = 16, ef_construction = 64);
    `);

    // Add updated_at trigger function
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION update_updated_at_column()
      RETURNS TRIGGER AS $$
      BEGIN
        NEW.updated_at = NOW();
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    // Add triggers for updated_at
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS update_knowledge_bases_updated_at ON knowledge_bases;
      CREATE TRIGGER update_knowledge_bases_updated_at
      BEFORE UPDATE ON knowledge_bases
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);

    await queryRunner.query(`
      DROP TRIGGER IF EXISTS update_knowledge_base_documents_updated_at ON knowledge_base_documents;
      CREATE TRIGGER update_knowledge_base_documents_updated_at
      BEFORE UPDATE ON knowledge_base_documents
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);

    await queryRunner.query(`
      DROP TRIGGER IF EXISTS update_ai_agents_updated_at ON ai_agents;
      CREATE TRIGGER update_ai_agents_updated_at
      BEFORE UPDATE ON ai_agents
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);

    await queryRunner.query(`
      DROP TRIGGER IF EXISTS update_ai_agent_steps_updated_at ON ai_agent_steps;
      CREATE TRIGGER update_ai_agent_steps_updated_at
      BEFORE UPDATE ON ai_agent_steps
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);

    await queryRunner.query(`
      DROP TRIGGER IF EXISTS update_ai_agent_executions_updated_at ON ai_agent_executions;
      CREATE TRIGGER update_ai_agent_executions_updated_at
      BEFORE UPDATE ON ai_agent_executions
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER IF EXISTS update_ai_agent_executions_updated_at ON ai_agent_executions;`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS update_ai_agent_steps_updated_at ON ai_agent_steps;`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS update_ai_agents_updated_at ON ai_agents;`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS update_knowledge_base_documents_updated_at ON knowledge_base_documents;`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS update_knowledge_bases_updated_at ON knowledge_bases;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_kb_chunks_embedding_hnsw;`);
    await queryRunner.query(`DROP TABLE IF EXISTS ai_agent_executions;`);
    await queryRunner.query(`DROP TABLE IF EXISTS ai_agent_steps;`);
    await queryRunner.query(`DROP TABLE IF EXISTS ai_agents;`);
    await queryRunner.query(`DROP TABLE IF EXISTS knowledge_base_chunks;`);
    await queryRunner.query(`DROP TABLE IF EXISTS knowledge_base_documents;`);
    await queryRunner.query(`DROP TABLE IF EXISTS knowledge_bases;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS update_updated_at_column();`);
  }
}