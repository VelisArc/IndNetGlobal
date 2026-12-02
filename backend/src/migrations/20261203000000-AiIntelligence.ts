import { MigrationInterface, QueryRunner } from 'typeorm';

export class AiIntelligence20261203000000 implements MigrationInterface {
  name = 'AiIntelligence20261203000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_models (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        name VARCHAR(200) NOT NULL,
        provider VARCHAR(50) NOT NULL,
        model_id VARCHAR(200) NOT NULL,
        api_key_encrypted TEXT,
        base_url TEXT,
        capabilities JSONB DEFAULT '[]',
        max_tokens INTEGER NOT NULL DEFAULT 4096,
        cost_per_1k_prompt_tokens NUMERIC(10,6) NOT NULL DEFAULT 0,
        cost_per_1k_completion_tokens NUMERIC(10,6) NOT NULL DEFAULT 0,
        is_default BOOLEAN NOT NULL DEFAULT false,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_models_org ON ai_models(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_models_default ON ai_models(organization_id, is_default)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_predictions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        model_id UUID,
        target_type VARCHAR(50) NOT NULL,
        target_id UUID NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed','expired')),
        input_features JSONB,
        prediction_result JSONB,
        confidence_score NUMERIC(10,4),
        explanation JSONB,
        shap_values JSONB,
        expires_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        error_message TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0,
        requested_by UUID,
        is_batch BOOLEAN NOT NULL DEFAULT false,
        batch_id UUID,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_predictions_org_status ON ai_predictions(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_predictions_target ON ai_predictions(organization_id, target_type, target_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_predictions_model ON ai_predictions(model_id, created_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_anomalies (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        entity_type VARCHAR(50) NOT NULL,
        entity_id UUID NOT NULL,
        metric_name VARCHAR(100) NOT NULL,
        metric_value NUMERIC(20,4) NOT NULL,
        baseline_value NUMERIC(20,4) NOT NULL,
        deviation_pct NUMERIC(10,4) NOT NULL,
        severity VARCHAR(20) NOT NULL CHECK (severity IN ('low','medium','high','critical')),
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved','false_positive')),
        confidence NUMERIC(5,4) NOT NULL,
        explanation TEXT,
        recommended_action TEXT,
        context JSONB DEFAULT '{}',
        detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        detected_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_anomalies_org ON ai_anomalies(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_anomalies_entity ON ai_anomalies(entity_type, entity_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_anomalies_severity ON ai_anomalies(organization_id, severity, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS ai_recommendations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id UUID NOT NULL,
        type VARCHAR(50) NOT NULL,
        title VARCHAR(200) NOT NULL,
        description TEXT,
        entity_type VARCHAR(50) NOT NULL,
        entity_id UUID NOT NULL,
        status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','rejected','expired')),
        confidence NUMERIC(5,4) NOT NULL,
        impact_score NUMERIC(5,2),
        potential_savings NUMERIC(14,2),
        currency VARCHAR(10) DEFAULT 'INR',
        accepted_at TIMESTAMPTZ,
        accepted_by UUID,
        rejected_at TIMESTAMPTZ,
        rejected_by UUID,
        rejection_reason TEXT,
        metadata JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_recommendations_org ON ai_recommendations(organization_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ai_recommendations_type_status ON ai_recommendations(organization_id, type, status)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS ai_recommendations`);
    await runner.query(`DROP TABLE IF EXISTS ai_anomalies`);
    await runner.query(`DROP TABLE IF EXISTS ai_predictions`);
    await runner.query(`DROP TABLE IF EXISTS ai_models`);
  }
}
