import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the persistence required by Advanced Analytics and adds fields used
 * by the demand, anomaly, and cohort services. This is additive so it is safe
 * for installations where the bootstrap migration has already run.
 */
export class AdvancedAnalyticsSchema20261127100000 implements MigrationInterface {
  name = 'AdvancedAnalyticsSchema20261127100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN CREATE TYPE attributions_type_enum AS ENUM (
        'marketing', 'sales', 'procurement', 'supplier', 'channel', 'campaign', 'content', 'touchpoint', 'custom'
      ); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE TYPE attributions_model_enum AS ENUM (
        'first_touch', 'last_touch', 'linear', 'time_decay', 'position_based', 'u_shaped', 'w_shaped',
        'data_driven', 'markov_chain', 'shapley', 'custom'
      ); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE TYPE attributions_status_enum AS ENUM (
        'draft', 'pending', 'computing', 'completed', 'failed', 'archived'
      ); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE TYPE optimizations_type_enum AS ENUM (
        'inventory', 'procurement', 'logistics', 'supplier_selection', 'pricing', 'production', 'workforce',
        'capacity', 'routing', 'scheduling', 'resource_allocation', 'portfolio', 'custom'
      ); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE TYPE optimizations_method_enum AS ENUM (
        'linear_programming', 'integer_programming', 'mixed_integer_programming', 'quadratic_programming',
        'nonlinear_programming', 'genetic_algorithm', 'simulated_annealing', 'particle_swarm', 'ant_colony',
        'gradient_descent', 'newton_method', 'interior_point', 'branch_and_bound', 'cutting_plane',
        'dynamic_programming', 'reinforcement_learning', 'bayesian_optimization', 'custom'
      ); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE TYPE optimizations_objective_enum AS ENUM (
        'minimize_cost', 'maximize_profit', 'minimize_time', 'maximize_service_level', 'minimize_risk',
        'maximize_sustainability', 'maximize_throughput', 'minimize_waste', 'maximize_utilization', 'custom'
      ); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
      DO $$ BEGIN CREATE TYPE optimizations_status_enum AS ENUM (
        'draft', 'formulating', 'solving', 'completed', 'feasible', 'solved', 'failed', 'infeasible',
        'unbounded', 'timeout', 'cancelled'
      ); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

      ALTER TYPE attributions_model_enum ADD VALUE IF NOT EXISTS 'u_shaped';
      ALTER TYPE attributions_model_enum ADD VALUE IF NOT EXISTS 'w_shaped';
      ALTER TYPE attributions_status_enum ADD VALUE IF NOT EXISTS 'pending';
      ALTER TYPE optimizations_status_enum ADD VALUE IF NOT EXISTS 'feasible';
      ALTER TYPE optimizations_status_enum ADD VALUE IF NOT EXISTS 'solved';

      CREATE TABLE IF NOT EXISTS attributions (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL,
        created_by UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        type attributions_type_enum NOT NULL,
        model attributions_model_enum NOT NULL,
        entity_type VARCHAR(100) NOT NULL,
        entity_id VARCHAR(100) NOT NULL,
        status attributions_status_enum NOT NULL DEFAULT 'draft',
        start_date TIMESTAMP NOT NULL,
        end_date TIMESTAMP NOT NULL,
        touchpoints JSONB NOT NULL,
        lookback_window INTEGER,
        conversion_window INTEGER,
        custom_weights JSONB,
        model_config JSONB,
        results JSONB,
        channel_summary JSONB,
        campaign_summary JSONB,
        model_comparison JSONB,
        path_analysis JSONB,
        computed_at TIMESTAMP,
        computation_time_ms INTEGER,
        error_message TEXT,
        channel_performance JSONB,
        journey_analysis JSONB,
        incrementality JSONB,
        counterfactuals JSONB,
        sensitivity_analysis JSONB,
        metadata JSONB,
        tags JSONB,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_attributions_organization_status ON attributions (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_attributions_type_status ON attributions (type, status);
      CREATE INDEX IF NOT EXISTS idx_attributions_model_status ON attributions (model, status);
      CREATE INDEX IF NOT EXISTS idx_attributions_entity ON attributions (entity_type, entity_id);
      CREATE INDEX IF NOT EXISTS idx_attributions_created_by ON attributions (created_by);

      CREATE TABLE IF NOT EXISTS optimizations (
        id UUID PRIMARY KEY,
        organization_id UUID NOT NULL,
        created_by UUID NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        type optimizations_type_enum NOT NULL,
        method optimizations_method_enum NOT NULL,
        objective optimizations_objective_enum NOT NULL,
        status optimizations_status_enum NOT NULL DEFAULT 'draft',
        variables JSONB NOT NULL,
        constraints JSONB NOT NULL,
        parameters JSONB,
        objective_weights JSONB,
        solver_config JSONB,
        solution JSONB,
        solver_info JSONB,
        dual_values JSONB,
        reduced_costs JSONB,
        sensitivity JSONB,
        sensitivity_analysis JSONB,
        scenarios JSONB,
        scenario_results JSONB,
        solver_log JSONB,
        metadata JSONB,
        tags JSONB,
        started_at TIMESTAMP,
        completed_at TIMESTAMP,
        solve_time_ms BIGINT,
        iterations INTEGER NOT NULL DEFAULT 0,
        nodes_explored INTEGER NOT NULL DEFAULT 0,
        optimality_gap NUMERIC(10,5),
        error_message TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_optimizations_organization_status ON optimizations (organization_id, status);
      CREATE INDEX IF NOT EXISTS idx_optimizations_type_status ON optimizations (type, status);
      CREATE INDEX IF NOT EXISTS idx_optimizations_method_status ON optimizations (method, status);
      CREATE INDEX IF NOT EXISTS idx_optimizations_created_by ON optimizations (created_by);

      ALTER TABLE IF EXISTS attributions
        ADD COLUMN IF NOT EXISTS model_config JSONB,
        ADD COLUMN IF NOT EXISTS channel_summary JSONB,
        ADD COLUMN IF NOT EXISTS campaign_summary JSONB,
        ADD COLUMN IF NOT EXISTS model_comparison JSONB,
        ADD COLUMN IF NOT EXISTS path_analysis JSONB,
        ADD COLUMN IF NOT EXISTS computed_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS computation_time_ms INTEGER,
        ADD COLUMN IF NOT EXISTS error_message TEXT;
      ALTER TABLE IF EXISTS optimizations
        ADD COLUMN IF NOT EXISTS objective_weights JSONB,
        ADD COLUMN IF NOT EXISTS solver_info JSONB,
        ADD COLUMN IF NOT EXISTS sensitivity_analysis JSONB,
        ADD COLUMN IF NOT EXISTS scenario_results JSONB,
        ADD COLUMN IF NOT EXISTS error_message TEXT;

      ALTER TABLE IF EXISTS ai_agent_executions
        ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        ADD COLUMN IF NOT EXISTS duration_ms INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS total_tool_calls INTEGER NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS parent_execution_id UUID;

      CREATE TABLE IF NOT EXISTS ai_agent_memory_entries (
        id VARCHAR(100) PRIMARY KEY,
        agent_id UUID NOT NULL,
        organization_id UUID NOT NULL,
        type VARCHAR(20) NOT NULL,
        content TEXT NOT NULL,
        importance NUMERIC(3,2) NOT NULL,
        timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
        tags TEXT NOT NULL,
        embedding TEXT,
        "accessCount" INTEGER NOT NULL DEFAULT 0,
        "lastAccessed" TIMESTAMP NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_agent_memory_owner ON ai_agent_memory_entries (agent_id, organization_id);
      CREATE INDEX IF NOT EXISTS idx_agent_memory_type ON ai_agent_memory_entries (type);
      CREATE INDEX IF NOT EXISTS idx_agent_memory_timestamp ON ai_agent_memory_entries (timestamp);

      CREATE TABLE IF NOT EXISTS ai_agent_episodic_memory (
        id VARCHAR(100) PRIMARY KEY,
        agent_id UUID NOT NULL,
        organization_id UUID NOT NULL,
        execution_id UUID NOT NULL,
        task TEXT NOT NULL,
        outcome VARCHAR(20) NOT NULL,
        "keyLearnings" TEXT NOT NULL,
        steps TEXT,
        timestamp TIMESTAMP NOT NULL DEFAULT NOW(),
        "durationMs" INTEGER NOT NULL,
        "toolCalls" INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_agent_episodic_owner ON ai_agent_episodic_memory (agent_id, organization_id);
      CREATE INDEX IF NOT EXISTS idx_agent_episodic_timestamp ON ai_agent_episodic_memory (timestamp);

      CREATE TABLE IF NOT EXISTS ai_agent_semantic_memory (
        id VARCHAR(100) PRIMARY KEY,
        agent_id UUID NOT NULL,
        organization_id UUID NOT NULL,
        concept TEXT NOT NULL,
        knowledge TEXT NOT NULL,
        confidence NUMERIC(3,2) NOT NULL,
        source TEXT NOT NULL,
        "lastUpdated" TIMESTAMP NOT NULL,
        "accessCount" INTEGER NOT NULL DEFAULT 0,
        "relatedConcepts" TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_agent_semantic_owner ON ai_agent_semantic_memory (agent_id, organization_id);
      CREATE INDEX IF NOT EXISTS idx_agent_semantic_concept ON ai_agent_semantic_memory (concept);
      CREATE INDEX IF NOT EXISTS idx_agent_semantic_confidence ON ai_agent_semantic_memory (confidence);

      CREATE TABLE IF NOT EXISTS ai_agent_procedural_memory (
        id VARCHAR(100) PRIMARY KEY,
        agent_id UUID NOT NULL,
        organization_id UUID NOT NULL,
        procedure TEXT NOT NULL,
        steps TEXT NOT NULL,
        "successRate" NUMERIC(3,2) NOT NULL,
        "avgDuration" INTEGER NOT NULL,
        "avgToolCalls" INTEGER NOT NULL,
        "lastUsed" TIMESTAMP NOT NULL,
        "useCount" INTEGER NOT NULL DEFAULT 0,
        variations TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_agent_procedural_owner ON ai_agent_procedural_memory (agent_id, organization_id);
      CREATE INDEX IF NOT EXISTS idx_agent_procedural_name ON ai_agent_procedural_memory (procedure);
      CREATE INDEX IF NOT EXISTS idx_agent_procedural_success_rate ON ai_agent_procedural_memory ("successRate");

      DO $$ BEGIN ALTER TYPE ai_embeddings_source_type_enum ADD VALUE IF NOT EXISTS 'custom';
      EXCEPTION WHEN undefined_object THEN NULL; END $$;
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Kept additive on rollback to avoid deleting analytics results created after migration.
  }
}
