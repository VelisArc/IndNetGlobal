import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * AI Supplier Risk Intelligence: multi-dimensional risk profiles, real-time
 * risk signals, ML models, alerts, mitigation plans, watchlists, assessment
 * history and peer benchmarking. Additive-only; SQLite relies on entity sync.
 */
export class AISupplierRiskIntelligence20261219000000 implements MigrationInterface {
  name = 'AISupplierRiskIntelligence20261219000000';

  async up(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_risk_profiles (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        supplier_id uuid NOT NULL,
        overall_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        overall_risk_level varchar(20) NOT NULL DEFAULT 'minimal'
          CHECK (overall_risk_level IN ('critical','high','medium','low','minimal')),
        financial_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        financial_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        operational_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        operational_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        compliance_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        compliance_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        esg_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        esg_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        cyber_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        cyber_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        geopolitical_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        geopolitical_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        reputational_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        reputational_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        strategic_risk_score numeric(5,2) NOT NULL DEFAULT 0,
        strategic_risk_level varchar(20) NOT NULL DEFAULT 'minimal',
        risk_trend jsonb,
        key_risk_factors jsonb,
        mitigation_summary jsonb,
        peer_benchmark jsonb,
        last_assessed_at timestamptz,
        next_assessment_due timestamptz,
        assessment_frequency_days integer NOT NULL DEFAULT 90 CHECK (assessment_frequency_days >= 1),
        assessed_by_id uuid,
        model_version varchar(50),
        confidence_score numeric(5,2),
        data_sources_used jsonb,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        created_by_id uuid
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_supplier_risk_profile_org_supplier ON supplier_risk_profiles (organization_id, supplier_id)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_supplier_risk_profile_org_level ON supplier_risk_profiles (organization_id, overall_risk_level)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_supplier_risk_profile_org_assessed ON supplier_risk_profiles (organization_id, last_assessed_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS risk_signals (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        supplier_id uuid NOT NULL,
        risk_profile_id uuid,
        signal_type varchar(60) NOT NULL,
        source varchar(60) NOT NULL,
        source_reference varchar(500),
        source_url varchar(1000),
        title varchar(500) NOT NULL,
        description text NOT NULL DEFAULT '',
        dimension varchar(40) NOT NULL,
        severity varchar(20) NOT NULL,
        confidence numeric(5,2) NOT NULL DEFAULT 50,
        impact_score numeric(5,2),
        likelihood_score numeric(5,2),
        detected_at timestamptz NOT NULL DEFAULT NOW(),
        event_date timestamptz,
        expires_at timestamptz,
        status varchar(30) NOT NULL DEFAULT 'active',
        tags jsonb,
        entities jsonb,
        geolocation jsonb,
        financial_impact jsonb,
        related_signals jsonb,
        ai_analysis jsonb,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_signal_org_supplier_detected ON risk_signals (organization_id, supplier_id, detected_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_signal_org_type_severity ON risk_signals (organization_id, signal_type, severity)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_signal_org_source_detected ON risk_signals (organization_id, source, detected_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_signal_supplier_status ON risk_signals (supplier_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS risk_models (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        version varchar(50) NOT NULL,
        description text,
        dimension varchar(40) NOT NULL,
        model_type varchar(100) NOT NULL,
        framework varchar(100),
        features jsonb NOT NULL DEFAULT '[]',
        hyperparameters jsonb NOT NULL DEFAULT '{}',
        training_config jsonb NOT NULL DEFAULT '{}',
        performance_metrics jsonb,
        drift_config jsonb,
        status varchar(30) NOT NULL DEFAULT 'draft',
        is_active boolean NOT NULL DEFAULT false,
        is_default boolean NOT NULL DEFAULT false,
        model_artifact jsonb,
        last_trained_at timestamptz,
        training_duration_seconds integer,
        trained_by_id uuid,
        created_by_id uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_risk_model_org_name_version ON risk_models (organization_id, name, version)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_model_org_dimension_active ON risk_models (organization_id, dimension, is_active)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS risk_alerts (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        supplier_id uuid NOT NULL,
        risk_profile_id uuid,
        trigger_signal_id uuid,
        alert_type varchar(100) NOT NULL,
        title varchar(500) NOT NULL,
        description text NOT NULL DEFAULT '',
        dimension varchar(40) NOT NULL,
        severity varchar(20) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'open',
        risk_score_delta numeric(5,2),
        assigned_to_id uuid,
        acknowledged_by_id uuid,
        acknowledged_at timestamptz,
        resolved_by_id uuid,
        resolved_at timestamptz,
        resolution_notes text,
        escalation_level integer NOT NULL DEFAULT 0,
        escalated_to_id uuid,
        escalated_at timestamptz,
        sla_due_at timestamptz,
        sla_breached boolean NOT NULL DEFAULT false,
        tags jsonb,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_alert_org_supplier_status ON risk_alerts (organization_id, supplier_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_alert_org_severity_status ON risk_alerts (organization_id, severity, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_alert_org_created ON risk_alerts (organization_id, created_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_alert_profile_status ON risk_alerts (risk_profile_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS risk_mitigation_plans (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        supplier_id uuid NOT NULL,
        risk_profile_id uuid,
        alert_id uuid,
        risk_dimension varchar(40) NOT NULL,
        title varchar(500) NOT NULL,
        description text NOT NULL DEFAULT '',
        objective text NOT NULL DEFAULT '',
        status varchar(20) NOT NULL DEFAULT 'planned',
        priority integer NOT NULL DEFAULT 3,
        estimated_risk_reduction numeric(5,2),
        actual_risk_reduction numeric(5,2),
        owner_id uuid NOT NULL,
        assignees jsonb,
        start_date date,
        target_date date NOT NULL,
        completed_at timestamptz,
        verified_by_id uuid,
        verified_at timestamptz,
        actions jsonb,
        milestones jsonb,
        budget numeric(18,2),
        actual_cost numeric(18,2),
        currency varchar(10) NOT NULL DEFAULT 'INR',
        success_criteria text,
        lessons_learned text,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        created_by_id uuid NOT NULL
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_mitigation_org_supplier_status ON risk_mitigation_plans (organization_id, supplier_id, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_mitigation_org_dimension_status ON risk_mitigation_plans (organization_id, risk_dimension, status)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_mitigation_alert_status ON risk_mitigation_plans (alert_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS supplier_watchlists (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        name varchar(200) NOT NULL,
        description text,
        status varchar(20) NOT NULL DEFAULT 'active',
        criteria jsonb NOT NULL DEFAULT '{}',
        supplier_ids jsonb,
        auto_add_suppliers boolean NOT NULL DEFAULT false,
        notification_enabled boolean NOT NULL DEFAULT true,
        notification_frequency varchar(20) NOT NULL DEFAULT 'immediate',
        notification_recipients jsonb,
        last_evaluated_at timestamptz,
        evaluation_frequency_hours integer NOT NULL DEFAULT 24 CHECK (evaluation_frequency_hours >= 1),
        matched_count integer NOT NULL DEFAULT 0,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW(),
        created_by_id uuid NOT NULL
      );
    `);
    await runner.query(`CREATE UNIQUE INDEX IF NOT EXISTS UQ_supplier_watchlist_org_name ON supplier_watchlists (organization_id, name)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_supplier_watchlist_org_status ON supplier_watchlists (organization_id, status)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS risk_assessment_history (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        supplier_id uuid NOT NULL,
        risk_profile_id uuid,
        overall_risk_score numeric(5,2) NOT NULL,
        overall_risk_level varchar(20) NOT NULL,
        dimension_scores jsonb NOT NULL DEFAULT '{}',
        key_factors jsonb,
        signals_considered integer NOT NULL DEFAULT 0,
        model_version varchar(50),
        confidence_score numeric(5,2),
        assessment_type varchar(50) NOT NULL DEFAULT 'scheduled',
        triggered_by varchar(100),
        assessed_by_id uuid,
        assessed_at timestamptz NOT NULL DEFAULT NOW(),
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_assessment_history_org_supplier_assessed ON risk_assessment_history (organization_id, supplier_id, assessed_at)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_risk_assessment_history_profile_assessed ON risk_assessment_history (risk_profile_id, assessed_at)`);

    await runner.query(`
      CREATE TABLE IF NOT EXISTS peer_benchmarking (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        organization_id varchar NOT NULL,
        supplier_id uuid,
        industry varchar(100) NOT NULL,
        dimension varchar(40) NOT NULL,
        peer_group_size integer NOT NULL,
        peer_average numeric(5,2) NOT NULL,
        peer_median numeric(5,2) NOT NULL,
        top_quartile numeric(5,2) NOT NULL,
        bottom_quartile numeric(5,2) NOT NULL,
        percentile numeric(5,2),
        supplier_score numeric(5,2),
        supplier_rank integer,
        benchmark_date date NOT NULL,
        data_source varchar(100) NOT NULL,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT NOW(),
        updated_at timestamptz NOT NULL DEFAULT NOW()
      );
    `);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_peer_benchmark_org_industry_dimension ON peer_benchmarking (organization_id, industry, dimension)`);
    await runner.query(`CREATE INDEX IF NOT EXISTS IDX_peer_benchmark_org_supplier_dimension ON peer_benchmarking (organization_id, supplier_id, dimension)`);
  }

  async down(runner: QueryRunner): Promise<void> {
    if (runner.connection.options.type !== 'postgres') return;
    await runner.query(`DROP TABLE IF EXISTS peer_benchmarking`);
    await runner.query(`DROP TABLE IF EXISTS risk_assessment_history`);
    await runner.query(`DROP TABLE IF EXISTS supplier_watchlists`);
    await runner.query(`DROP TABLE IF EXISTS risk_mitigation_plans`);
    await runner.query(`DROP TABLE IF EXISTS risk_alerts`);
    await runner.query(`DROP TABLE IF EXISTS risk_models`);
    await runner.query(`DROP TABLE IF EXISTS risk_signals`);
    await runner.query(`DROP TABLE IF EXISTS supplier_risk_profiles`);
  }
}