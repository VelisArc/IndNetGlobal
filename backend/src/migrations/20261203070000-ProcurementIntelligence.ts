import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Procurement Intelligence Module: AI-powered spend forecasting, supplier knowledge graph,
 * autonomous sourcing, contract intelligence, risk early warnings, and spend optimization.
 */
export class ProcurementIntelligence20261203070000 implements MigrationInterface {
  name = 'ProcurementIntelligence20261203070000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;

    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "vector"`); // For embeddings

    // ============================================================
    // SPEND FORECASTS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS spend_forecasts (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        forecast_type VARCHAR(50) NOT NULL CHECK (forecast_type IN ('monthly','quarterly','yearly','custom')),
        forecast_period_start DATE NOT NULL,
        forecast_period_end DATE NOT NULL,
        category VARCHAR(100) NOT NULL DEFAULT 'all',
        supplier_id VARCHAR(100) NOT NULL DEFAULT 'all',
        predicted_spend NUMERIC(14,2) NOT NULL,
        confidence_interval_lower NUMERIC(14,2) NOT NULL,
        confidence_interval_upper NUMERIC(14,2) NOT NULL,
        confidence_score NUMERIC(5,2) NOT NULL,
        model_version VARCHAR(50) NOT NULL,
        model_features JSONB DEFAULT '{}',
        feature_importance JSONB DEFAULT '{}',
        scenario_analysis JSONB DEFAULT '{}',
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','validated','rejected','expired')),
        actual_spend NUMERIC(14,2),
        accuracy_pct NUMERIC(5,2),
        notes TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sf_org_period ON spend_forecasts(organization_id, forecast_period_start)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sf_org_model_status ON spend_forecasts(organization_id, model_version, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sf_org_category ON spend_forecasts(organization_id, category)`);

    // ============================================================
    // SUPPLIER KNOWLEDGE GRAPH - NODES
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_knowledge_nodes (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        node_type VARCHAR(50) NOT NULL CHECK (node_type IN ('supplier','product','category','risk_factor','certification','location','financial_entity','compliance_standard')),
        external_id VARCHAR(200) NOT NULL,
        name VARCHAR(300) NOT NULL,
        properties JSONB DEFAULT '{}',
        embeddings JSONB DEFAULT '{}',
        confidence_score NUMERIC(5,2) DEFAULT 0,
        status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active','inactive','merged','archived')),
        merged_into_id UUID,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_skn_org_type ON supplier_knowledge_nodes(organization_id, node_type)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_skn_org_ext ON supplier_knowledge_nodes(organization_id, node_type, external_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_skn_org_name ON supplier_knowledge_nodes(organization_id, name)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_skn_status ON supplier_knowledge_nodes(organization_id, status)`);

    // ============================================================
    // SUPPLIER KNOWLEDGE GRAPH - EDGES
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_knowledge_edges (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        source_id UUID NOT NULL,
        target_id UUID NOT NULL,
        edge_type VARCHAR(50) NOT NULL CHECK (edge_type IN ('supplies','competes_with','partners_with','subsidiary_of','certified_by','located_in','financially_linked','shares_risk_with','alternative_to','depends_on')),
        properties JSONB DEFAULT '{}',
        confidence_score NUMERIC(5,2) NOT NULL,
        evidence JSONB DEFAULT '[]',
        derivation VARCHAR(20) DEFAULT 'inferred' CHECK (derivation IN ('manual','inferred','ml_predicted','external_feed')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ske_org_type ON supplier_knowledge_edges(organization_id, edge_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ske_source_target ON supplier_knowledge_edges(source_id, target_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ske_org_confidence ON supplier_knowledge_edges(organization_id, confidence_score)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ske_source ON supplier_knowledge_edges(source_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ske_target ON supplier_knowledge_edges(target_id)`);

    // ============================================================
    // AUTONOMOUS SOURCING EVENTS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS autonomous_sourcing_events (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        title VARCHAR(300) NOT NULL,
        description TEXT,
        requirements JSONB DEFAULT '{}',
        ai_configuration JSONB DEFAULT '{}',
        discovered_suppliers JSONB DEFAULT '[]',
        invited_suppliers JSONB DEFAULT '[]',
        bids JSONB DEFAULT '[]',
        negotiation_log JSONB DEFAULT '[]',
        award_decision JSONB,
        performance_metrics JSONB DEFAULT '{}',
        status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','ai_analyzing','supplier_discovery','inviting','bidding','ai_evaluating','negotiating','awarded','completed','cancelled','failed')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        completed_at TIMESTAMPTZ
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ase_org_status ON autonomous_sourcing_events(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_ase_org_created ON autonomous_sourcing_events(organization_id, created_at)`);

    // ============================================================
    // CONTRACT INTELLIGENCE RECORDS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS contract_intelligence_records (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        contract_id VARCHAR(100) NOT NULL,
        supplier_id VARCHAR(100),
        contract_type VARCHAR(50) NOT NULL,
        contract_title VARCHAR(300) NOT NULL,
        contract_text TEXT,
        document_metadata JSONB DEFAULT '{}',
        extracted_entities JSONB DEFAULT '{}',
        risk_analysis JSONB DEFAULT '{}',
        compliance_check JSONB DEFAULT '{}',
        financial_impact JSONB DEFAULT '{}',
        ai_insights JSONB DEFAULT '{}',
        status VARCHAR(30) DEFAULT 'pending' CHECK (status IN ('pending','analyzing','completed','reviewed','archived')),
        human_review JSONB DEFAULT '{}',
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cir_org_type ON contract_intelligence_records(organization_id, contract_type)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cir_org_supplier ON contract_intelligence_records(organization_id, supplier_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_cir_org_risk ON contract_intelligence_records(organization_id, (risk_analysis->>'risk_level'))`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_cir_org_contract ON contract_intelligence_records(organization_id, contract_id)`);

    // ============================================================
    // RISK EARLY WARNINGS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS risk_early_warnings (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        risk_category VARCHAR(50) NOT NULL CHECK (risk_category IN ('financial','operational','compliance','reputational','geopolitical','cyber','supply_chain','quality','esg','concentration')),
        supplier_id VARCHAR(100),
        product_id VARCHAR(100),
        contract_id VARCHAR(100),
        severity VARCHAR(20) NOT NULL CHECK (severity IN ('info','low','medium','high','critical')),
        risk_score NUMERIC(5,2) NOT NULL,
        title VARCHAR(300) NOT NULL,
        description TEXT NOT NULL,
        evidence JSONB DEFAULT '{}',
        impact_assessment JSONB DEFAULT '{}',
        recommended_actions JSONB DEFAULT '[]',
        mitigation_plan JSONB DEFAULT '{}',
        status VARCHAR(30) DEFAULT 'open' CHECK (status IN ('open','acknowledged','investigating','mitigating','resolved','false_positive','superseded')),
        assigned_to UUID,
        acknowledged_by UUID,
        acknowledged_at TIMESTAMPTZ,
        resolved_at TIMESTAMPTZ,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rew_org_status ON risk_early_warnings(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rew_org_category_severity ON risk_early_warnings(organization_id, risk_category, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rew_org_supplier_status ON risk_early_warnings(organization_id, supplier_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rew_org_risk_score ON risk_early_warnings(organization_id, risk_score)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_rew_assigned ON risk_early_warnings(assigned_to) WHERE assigned_to IS NOT NULL`);

    // ============================================================
    // SPEND OPTIMIZATION RECOMMENDATIONS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS spend_optimization_recommendations (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        recommendation_type VARCHAR(50) NOT NULL CHECK (recommendation_type IN ('consolidation','substitution','renegotiation','volume_discount','payment_terms','spec_optimization','demand_management','supplier_rationalization','contract_restructuring','maverick_spend_control')),
        category VARCHAR(100) NOT NULL,
        supplier_id VARCHAR(100),
        title VARCHAR(300) NOT NULL,
        description TEXT NOT NULL,
        analysis JSONB DEFAULT '{}',
        current_annual_spend NUMERIC(14,2) NOT NULL,
        projected_annual_spend NUMERIC(14,2) NOT NULL,
        potential_annual_savings NUMERIC(14,2) NOT NULL,
        savings_percentage NUMERIC(5,2) NOT NULL,
        currency VARCHAR(10) DEFAULT 'INR',
        implementation_plan JSONB DEFAULT '{}',
        risk_assessment JSONB DEFAULT '{}',
        validation JSONB DEFAULT '{}',
        status VARCHAR(30) DEFAULT 'identified' CHECK (status IN ('identified','analyzing','validated','approved','implementing','implemented','rejected','deferred')),
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        implemented_at TIMESTAMPTZ
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sor_org_status ON spend_optimization_recommendations(organization_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sor_org_type_savings ON spend_optimization_recommendations(organization_id, recommendation_type, potential_annual_savings)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_sor_org_category ON spend_optimization_recommendations(organization_id, category)`);

    // ============================================================
    // ML MODEL REGISTRY
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS ml_model_registry (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        model_name VARCHAR(100) NOT NULL,
        model_type VARCHAR(50) NOT NULL CHECK (model_type IN ('spend_forecasting','supplier_matching','risk_scoring','price_prediction','demand_forecasting','anomaly_detection','contract_analysis','negotiation_agent','category_classification','supplier_clustering')),
        version VARCHAR(50) NOT NULL,
        configuration JSONB DEFAULT '{}',
        performance_metrics JSONB DEFAULT '{}',
        drift_monitoring JSONB DEFAULT '{}',
        status VARCHAR(20) DEFAULT 'training' CHECK (status IN ('training','validating','staging','production','deprecated','archived')),
        deployment JSONB DEFAULT '{}',
        notes TEXT,
        created_by UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        deployed_at TIMESTAMPTZ
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_mmr_org_type_status ON ml_model_registry(organization_id, model_type, status)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_mmr_org_name_version ON ml_model_registry(organization_id, model_name, version)`);

    // ============================================================
    // PROCUREMENT INTELLIGENCE SNAPSHOTS
    // ============================================================
    await runner.query(`
      CREATE TABLE IF NOT EXISTS procurement_intelligence_snapshots (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id VARCHAR(100) NOT NULL,
        snapshot_date DATE NOT NULL,
        snapshot_type VARCHAR(50) NOT NULL CHECK (snapshot_type IN ('daily','weekly','monthly','quarterly','on_demand')),
        spend_analytics JSONB DEFAULT '{}',
        supplier_health JSONB DEFAULT '{}',
        risk_summary JSONB DEFAULT '{}',
        savings_pipeline JSONB DEFAULT '{}',
        sourcing_performance JSONB DEFAULT '{}',
        contract_intelligence JSONB DEFAULT '{}',
        ml_model_health JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS idx_pis_org_date_type ON procurement_intelligence_snapshots(organization_id, snapshot_date, snapshot_type)`);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS uix_pis_org_date_type ON procurement_intelligence_snapshots(organization_id, snapshot_date, snapshot_type)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP TABLE IF EXISTS procurement_intelligence_snapshots`);
    await runner.query(`DROP TABLE IF EXISTS ml_model_registry`);
    await runner.query(`DROP TABLE IF EXISTS spend_optimization_recommendations`);
    await runner.query(`DROP TABLE IF EXISTS risk_early_warnings`);
    await runner.query(`DROP TABLE IF EXISTS contract_intelligence_records`);
    await runner.query(`DROP TABLE IF EXISTS autonomous_sourcing_events`);
    await runner.query(`DROP TABLE IF EXISTS supplier_knowledge_edges`);
    await runner.query(`DROP TABLE IF EXISTS supplier_knowledge_nodes`);
    await runner.query(`DROP TABLE IF EXISTS spend_forecasts`);
  }
}