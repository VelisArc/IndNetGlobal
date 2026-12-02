import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class IntelligentEcosystemExpansion20261129000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ==================== SUPPLIER INTELLIGENCE ====================
    
    await queryRunner.createTable(new Table({
      name: 'supplier_intelligence_profiles',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'supplier_id', type: 'varchar', length: '100' },
        { name: 'parent_supplier_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'overall_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'financial_health_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'operational_excellence_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'quality_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'delivery_reliability_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'innovation_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'esg_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'relationship_strength_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'strategic_alignment_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'risk_tier', type: 'varchar', length: '20', default: "'medium'" },
        { name: 'strategic_tier', type: 'varchar', length: '20', default: "'standard'" },
        { name: 'engagement_status', type: 'varchar', length: '20', default: "'active'" },
        { name: 'financial_intelligence', type: 'jsonb', default: "'{}'" },
        { name: 'operational_intelligence', type: 'jsonb', default: "'{}'" },
        { name: 'quality_intelligence', type: 'jsonb', default: "'{}'" },
        { name: 'esg_intelligence', type: 'jsonb', default: "'{}'" },
        { name: 'relationship_intelligence', type: 'jsonb', default: "'{}'" },
        { name: 'innovation_intelligence', type: 'jsonb', default: "'{}'" },
        { name: 'performance_history', type: 'jsonb', default: "'[]'" },
        { name: 'ai_insights', type: 'jsonb', default: "'{}'" },
        { name: 'benchmarks', type: 'jsonb', default: "'{}'" },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'last_updated_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'last_full_assessment', type: 'timestamp', isNullable: true },
        { name: 'next_assessment_due', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('supplier_intelligence_profiles', new TableIndex({
      name: 'IDX_supplier_intelligence_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
      isUnique: true,
    }));

    await queryRunner.createIndex('supplier_intelligence_profiles', new TableIndex({
      name: 'IDX_supplier_intelligence_org_score',
      columnNames: ['organization_id', 'overall_score'],
    }));

    await queryRunner.createIndex('supplier_intelligence_profiles', new TableIndex({
      name: 'IDX_supplier_intelligence_org_risk',
      columnNames: ['organization_id', 'risk_tier'],
    }));

    await queryRunner.createIndex('supplier_intelligence_profiles', new TableIndex({
      name: 'IDX_supplier_intelligence_org_strategic',
      columnNames: ['organization_id', 'strategic_tier'],
    }));

    await queryRunner.createTable(new Table({
      name: 'supplier_scorecards',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'supplier_id', type: 'varchar', length: '100' },
        { name: 'period', type: 'varchar', length: '30' },
        { name: 'scorecard_type', type: 'varchar', length: '30', default: "'monthly'" },
        { name: 'category_scores', type: 'jsonb', default: "'{}'" },
        { name: 'overall_weighted_score', type: 'numeric', precision: 5, scale: 2 },
        { name: 'rating', type: 'varchar', length: '20' },
        { name: 'detailed_metrics', type: 'jsonb', default: "'{}'" },
        { name: 'incidents', type: 'jsonb', default: "'[]'" },
        { name: 'improvement_actions', type: 'jsonb', default: "'[]'" },
        { name: 'review', type: 'jsonb', default: "'{}'" },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('supplier_scorecards', new TableIndex({
      name: 'IDX_supplier_scorecards_org_supplier_period',
      columnNames: ['organization_id', 'supplier_id', 'period'],
    }));

    await queryRunner.createIndex('supplier_scorecards', new TableIndex({
      name: 'IDX_supplier_scorecards_org_type_period',
      columnNames: ['organization_id', 'scorecard_type', 'period'],
    }));

    await queryRunner.createTable(new Table({
      name: 'supplier_risk_signals',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'supplier_id', type: 'varchar', length: '100' },
        { name: 'signal_type', type: 'varchar', length: '50' },
        { name: 'severity', type: 'varchar', length: '20' },
        { name: 'title', type: 'varchar', length: '300' },
        { name: 'description', type: 'text' },
        { name: 'signal_data', type: 'jsonb', default: "'{}'" },
        { name: 'impact_assessment', type: 'jsonb', default: "'{}'" },
        { name: 'recommended_actions', type: 'jsonb', default: "'[]'" },
        { name: 'status', type: 'varchar', length: '30', default: "'open'" },
        { name: 'assigned_to', type: 'uuid', isNullable: true },
        { name: 'acknowledged_by', type: 'uuid', isNullable: true },
        { name: 'acknowledged_at', type: 'timestamp', isNullable: true },
        { name: 'resolved_at', type: 'timestamp', isNullable: true },
        { name: 'detected_at', type: 'timestamp' },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('supplier_risk_signals', new TableIndex({
      name: 'IDX_supplier_risk_signals_org_supplier_type',
      columnNames: ['organization_id', 'supplier_id', 'signal_type'],
    }));

    await queryRunner.createIndex('supplier_risk_signals', new TableIndex({
      name: 'IDX_supplier_risk_signals_org_severity_status',
      columnNames: ['organization_id', 'severity', 'status'],
    }));

    await queryRunner.createIndex('supplier_risk_signals', new TableIndex({
      name: 'IDX_supplier_risk_signals_org_detected',
      columnNames: ['organization_id', 'detected_at'],
    }));

    await queryRunner.createTable(new Table({
      name: 'supplier_market_intelligence',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'supplier_id', type: 'varchar', length: '100' },
        { name: 'intelligence_type', type: 'varchar', length: '50' },
        { name: 'title', type: 'varchar', length: '300' },
        { name: 'summary', type: 'text' },
        { name: 'full_content', type: 'text', isNullable: true },
        { name: 'metadata', type: 'jsonb', default: "'{}'" },
        { name: 'impact_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'status', type: 'varchar', length: '30', default: "'new'" },
        { name: 'reviewed_by', type: 'uuid', isNullable: true },
        { name: 'reviewed_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('supplier_market_intelligence', new TableIndex({
      name: 'IDX_supplier_market_intel_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
    }));

    await queryRunner.createIndex('supplier_market_intelligence', new TableIndex({
      name: 'IDX_supplier_market_intel_org_type',
      columnNames: ['organization_id', 'intelligence_type'],
    }));

    // ==================== SPEND ANALYTICS ====================

    await queryRunner.createTable(new Table({
      name: 'spend_cube',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'period', type: 'varchar', length: '20' },
        { name: 'category_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'category_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'subcategory_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'subcategory_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'supplier_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'supplier_name', type: 'varchar', length: '300', isNullable: true },
        { name: 'business_unit_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'business_unit_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'region_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'region_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'spend_amount', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'spend_amount_local', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'currency', type: 'varchar', length: '10', default: "'INR'" },
        { name: 'exchange_rate', type: 'numeric', precision: 10, scale: 4, default: 1 },
        { name: 'transaction_count', type: 'int', default: 0 },
        { name: 'po_count', type: 'int', default: 0 },
        { name: 'invoice_count', type: 'int', default: 0 },
        { name: 'contract_coverage_pct', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'maverick_spend_pct', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'metadata', type: 'jsonb', default: "'{}'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('spend_cube', new TableIndex({
      name: 'IDX_spend_cube_org_period',
      columnNames: ['organization_id', 'period'],
    }));

    await queryRunner.createIndex('spend_cube', new TableIndex({
      name: 'IDX_spend_cube_org_category',
      columnNames: ['organization_id', 'category_id'],
    }));

    await queryRunner.createIndex('spend_cube', new TableIndex({
      name: 'IDX_spend_cube_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
    }));

    await queryRunner.createIndex('spend_cube', new TableIndex({
      name: 'IDX_spend_cube_org_bu',
      columnNames: ['organization_id', 'business_unit_id'],
    }));

    await queryRunner.createTable(new Table({
      name: 'category_strategies',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'category_id', type: 'varchar', length: '100' },
        { name: 'category_name', type: 'varchar', length: '200' },
        { name: 'parent_category_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'status', type: 'varchar', length: '30', default: "'draft'" },
        { name: 'strategy_type', type: 'varchar', length: '20', default: "'standard'" },
        { name: 'supply_risk_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'profit_impact_score', type: 'numeric', precision: 5, scale: 2, default: 50 },
        { name: 'kraljic_position', type: 'jsonb', default: "'{}'" },
        { name: 'annual_spend', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'spend_growth_rate', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'supplier_count', type: 'int', default: 0 },
        { name: 'contract_coverage', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'maverick_spend_pct', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'spend_by_supplier', type: 'jsonb', default: "'{}'" },
        { name: 'spend_by_region', type: 'jsonb', default: "'{}'" },
        { name: 'spend_by_business_unit', type: 'jsonb', default: "'{}'" },
        { name: 'supplier_base', type: 'jsonb', default: "'{}'" },
        { name: 'strategy', type: 'jsonb', default: "'{}'" },
        { name: 'targets', type: 'jsonb', default: "'{}'" },
        { name: 'kpis', type: 'jsonb', default: "'{}'" },
        { name: 'category_manager_id', type: 'uuid', isNullable: true },
        { name: 'executive_sponsor_id', type: 'uuid', isNullable: true },
        { name: 'steering_committee', type: 'jsonb', default: "'[]'" },
        { name: 'last_reviewed_at', type: 'timestamp', isNullable: true },
        { name: 'next_review_due', type: 'timestamp', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('category_strategies', new TableIndex({
      name: 'IDX_category_strategies_org_category',
      columnNames: ['organization_id', 'category_id'],
    }));

    await queryRunner.createIndex('category_strategies', new TableIndex({
      name: 'IDX_category_strategies_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createTable(new Table({
      name: 'savings_tracking',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'initiative_id', type: 'varchar', length: '100' },
        { name: 'category_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'category_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'fiscal_year', type: 'varchar', length: '30' },
        { name: 'quarter', type: 'varchar', length: '20' },
        { name: 'savings_type', type: 'varchar', length: '50' },
        { name: 'title', type: 'varchar', length: '300' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'baseline_spend', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'target_savings', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'validated_savings', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'approved_savings', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'implemented_savings', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'realized_savings', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'status', type: 'varchar', length: '30', default: "'identified'" },
        { name: 'validation', type: 'jsonb', default: "'{}'" },
        { name: 'implementation', type: 'jsonb', default: "'{}'" },
        { name: 'tracking', type: 'jsonb', default: "'{}'" },
        { name: 'owner_id', type: 'uuid', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'implemented_at', type: 'timestamp', isNullable: true },
        { name: 'realized_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('savings_tracking', new TableIndex({
      name: 'IDX_savings_tracking_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createIndex('savings_tracking', new TableIndex({
      name: 'IDX_savings_tracking_org_category',
      columnNames: ['organization_id', 'category_id'],
    }));

    await queryRunner.createIndex('savings_tracking', new TableIndex({
      name: 'IDX_savings_tracking_org_fiscal',
      columnNames: ['organization_id', 'fiscal_year'],
    }));

    await queryRunner.createIndex('savings_tracking', new TableIndex({
      name: 'IDX_savings_tracking_org_initiative',
      columnNames: ['organization_id', 'initiative_id'],
    }));

    await queryRunner.createTable(new Table({
      name: 'maverick_spend_detection',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'po_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'invoice_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'supplier_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'supplier_name', type: 'varchar', length: '300', isNullable: true },
        { name: 'category_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'category_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'business_unit_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'requester_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'requester_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'spend_amount', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'currency', type: 'varchar', length: '10', default: "'INR'" },
        { name: 'detection_type', type: 'varchar', length: '50' },
        { name: 'status', type: 'varchar', length: '20', default: "'detected'" },
        { name: 'detection_details', type: 'jsonb', default: "'{}'" },
        { name: 'investigation', type: 'jsonb', default: "'{}'" },
        { name: 'resolution', type: 'jsonb', default: "'{}'" },
        { name: 'detected_by', type: 'uuid', isNullable: true },
        { name: 'detected_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('maverick_spend_detection', new TableIndex({
      name: 'IDX_maverick_spend_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createIndex('maverick_spend_detection', new TableIndex({
      name: 'IDX_maverick_spend_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
    }));

    await queryRunner.createIndex('maverick_spend_detection', new TableIndex({
      name: 'IDX_maverick_spend_org_category',
      columnNames: ['organization_id', 'category_id'],
    }));

    await queryRunner.createIndex('maverick_spend_detection', new TableIndex({
      name: 'IDX_maverick_spend_org_detected',
      columnNames: ['organization_id', 'detected_at'],
    }));

    await queryRunner.createTable(new Table({
      name: 'spend_forecasts',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'forecast_period', type: 'varchar', length: '20' },
        { name: 'forecast_type', type: 'varchar', length: '50' },
        { name: 'category_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'category_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'supplier_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'predicted_spend', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'confidence_interval_lower', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'confidence_interval_upper', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'confidence_score', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'model_version', type: 'varchar', length: '50' },
        { name: 'model_features', type: 'jsonb', default: "'{}'" },
        { name: 'feature_importance', type: 'jsonb', default: "'{}'" },
        { name: 'scenario_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'status', type: 'varchar', length: '20', default: "'pending'" },
        { name: 'actual_spend', type: 'numeric', precision: 14, scale: 2, isNullable: true },
        { name: 'accuracy_pct', type: 'numeric', precision: 5, scale: 2, isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('spend_forecasts', new TableIndex({
      name: 'IDX_spend_forecasts_org_period',
      columnNames: ['organization_id', 'forecast_period'],
    }));

    await queryRunner.createIndex('spend_forecasts', new TableIndex({
      name: 'IDX_spend_forecasts_org_category',
      columnNames: ['organization_id', 'category_id'],
    }));

    await queryRunner.createIndex('spend_forecasts', new TableIndex({
      name: 'IDX_spend_forecasts_org_model',
      columnNames: ['organization_id', 'model_version'],
    }));

    await queryRunner.createTable(new Table({
      name: 'supplier_concentration_analysis',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'analysis_date', type: 'date' },
        { name: 'category_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'overall_metrics', type: 'jsonb', default: "'{}'" },
        { name: 'by_category', type: 'jsonb', default: "'{}'" },
        { name: 'critical_dependencies', type: 'jsonb', default: "'[]'" },
        { name: 'diversification_opportunities', type: 'jsonb', default: "'[]'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('supplier_concentration_analysis', new TableIndex({
      name: 'IDX_supplier_concentration_org_date',
      columnNames: ['organization_id', 'analysis_date'],
    }));

    await queryRunner.createTable(new Table({
      name: 'category_taxonomy',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'code', type: 'varchar', length: '50' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'parent_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'level', type: 'int', default: 0 },
        { name: 'sort_order', type: 'int', default: 0 },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_leaf', type: 'boolean', default: false },
        { name: 'attributes', type: 'jsonb', default: "'{}'" },
        { name: 'sourcing_strategy', type: 'jsonb', default: "'{}'" },
        { name: 'category_manager_id', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('category_taxonomy', new TableIndex({
      name: 'IDX_category_taxonomy_org_parent',
      columnNames: ['organization_id', 'parent_id'],
    }));

    await queryRunner.createIndex('category_taxonomy', new TableIndex({
      name: 'IDX_category_taxonomy_org_level',
      columnNames: ['organization_id', 'level'],
    }));

    await queryRunner.createIndex('category_taxonomy', new TableIndex({
      name: 'UQ_category_taxonomy_org_code',
      columnNames: ['organization_id', 'code'],
      isUnique: true,
    }));

    // ==================== INTELLIGENT DOCUMENT PROCESSING ====================

    await queryRunner.createTable(new Table({
      name: 'idp_processing_jobs',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'document_type', type: 'varchar', length: '50' },
        { name: 'source_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'source_type', type: 'varchar', length: '100', isNullable: true },
        { name: 'original_filename', type: 'varchar', length: '300' },
        { name: 'file_extension', type: 'varchar', length: '100' },
        { name: 'file_size_bytes', type: 'bigint' },
        { name: 'mime_type', type: 'varchar', length: '100' },
        { name: 'storage_path', type: 'varchar', length: '500' },
        { name: 'status', type: 'varchar', length: '30', default: "'uploaded'" },
        { name: 'preprocessing', type: 'jsonb', default: "'{}'" },
        { name: 'ocr_results', type: 'jsonb', default: "'{}'" },
        { name: 'extracted_fields', type: 'jsonb', default: "'{}'" },
        { name: 'line_items', type: 'jsonb', default: "'[]'" },
        { name: 'validation_results', type: 'jsonb', default: "'{}'" },
        { name: 'posting_results', type: 'jsonb', default: "'{}'" },
        { name: 'human_review', type: 'jsonb', default: "'{}'" },
        { name: 'metadata', type: 'jsonb', default: "'{}'" },
        { name: 'processing_log', type: 'jsonb', default: "'[]'" },
        { name: 'retry_count', type: 'int', default: 0 },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('idp_processing_jobs', new TableIndex({
      name: 'IDX_idp_jobs_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createIndex('idp_processing_jobs', new TableIndex({
      name: 'IDX_idp_jobs_org_doctype',
      columnNames: ['organization_id', 'document_type'],
    }));

    await queryRunner.createIndex('idp_processing_jobs', new TableIndex({
      name: 'IDX_idp_jobs_org_source',
      columnNames: ['organization_id', 'source_id'],
    }));

    await queryRunner.createIndex('idp_processing_jobs', new TableIndex({
      name: 'IDX_idp_jobs_org_created',
      columnNames: ['organization_id', 'created_at'],
    }));

    await queryRunner.createTable(new Table({
      name: 'idp_document_templates',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'version', type: 'varchar', length: '50' },
        { name: 'document_type', type: 'varchar', length: '50' },
        { name: 'supplier_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'supplier_name', type: 'varchar', length: '300', isNullable: true },
        { name: 'field_definitions', type: 'jsonb', default: "'[]'" },
        { name: 'table_definitions', type: 'jsonb', default: "'[]'" },
        { name: 'classification', type: 'jsonb', default: "'{}'" },
        { name: 'preprocessing', type: 'jsonb', default: "'{}'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_default', type: 'boolean', default: false },
        { name: 'usage_count', type: 'int', default: 0 },
        { name: 'avg_accuracy', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('idp_document_templates', new TableIndex({
      name: 'IDX_idp_templates_org_type_active',
      columnNames: ['organization_id', 'document_type', 'is_active'],
    }));

    await queryRunner.createIndex('idp_document_templates', new TableIndex({
      name: 'UQ_idp_templates_org_name_version',
      columnNames: ['organization_id', 'name', 'version'],
      isUnique: true,
    }));

    await queryRunner.createTable(new Table({
      name: 'idp_ocr_engines',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'engine_name', type: 'varchar', length: '50' },
        { name: 'engine_type', type: 'varchar', length: '50' },
        { name: 'configuration', type: 'jsonb', default: "'{}'" },
        { name: 'pricing', type: 'jsonb', default: "'{}'" },
        { name: 'performance', type: 'jsonb', default: "'{}'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'is_default', type: 'boolean', default: false },
        { name: 'priority', type: 'int', default: 0 },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('idp_ocr_engines', new TableIndex({
      name: 'IDX_idp_ocr_engines_org_active',
      columnNames: ['organization_id', 'is_active'],
    }));

    await queryRunner.createTable(new Table({
      name: 'idp_validation_rules',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'document_type', type: 'varchar', length: '50' },
        { name: 'rule_type', type: 'varchar', length: '30' },
        { name: 'rule_config', type: 'jsonb', default: "'{}'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'priority', type: 'int', default: 0 },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('idp_validation_rules', new TableIndex({
      name: 'IDX_idp_rules_org_type_active',
      columnNames: ['organization_id', 'document_type', 'is_active'],
    }));

    await queryRunner.createTable(new Table({
      name: 'idp_document_classifications',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'processing_job_id', type: 'varchar', length: '100' },
        { name: 'predicted_type', type: 'varchar', length: '50' },
        { name: 'confidence', type: 'numeric', precision: 5, scale: 2 },
        { name: 'all_predictions', type: 'jsonb', default: "'[]'" },
        { name: 'features_used', type: 'jsonb', default: "'{}'" },
        { name: 'status', type: 'varchar', length: '20', default: "'auto'" },
        { name: 'corrected_type', type: 'varchar', length: '50', isNullable: true },
        { name: 'corrected_by', type: 'uuid', isNullable: true },
        { name: 'corrected_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('idp_document_classifications', new TableIndex({
      name: 'IDX_idp_classifications_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createIndex('idp_document_classifications', new TableIndex({
      name: 'IDX_idp_classifications_org_predicted',
      columnNames: ['organization_id', 'predicted_type'],
    }));

    await queryRunner.createTable(new Table({
      name: 'idp_extraction_models',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'version', type: 'varchar', length: '50' },
        { name: 'document_type', type: 'varchar', length: '50' },
        { name: 'model_type', type: 'varchar', length: '50' },
        { name: 'configuration', type: 'jsonb', default: "'{}'" },
        { name: 'performance', type: 'jsonb', default: "'{}'" },
        { name: 'model_path', type: 'varchar', length: '500' },
        { name: 'status', type: 'varchar', length: '30', default: "'training'" },
        { name: 'deployment', type: 'jsonb', default: "'{}'" },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'deployed_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('idp_extraction_models', new TableIndex({
      name: 'IDX_idp_models_org_type_status',
      columnNames: ['organization_id', 'document_type', 'status'],
    }));

    await queryRunner.createTable(new Table({
      name: 'idp_processing_queue',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'processing_job_id', type: 'varchar', length: '100' },
        { name: 'status', type: 'varchar', length: '20', default: "'pending'" },
        { name: 'priority', type: 'int', default: 5 },
        { name: 'attempts', type: 'int', default: 0 },
        { name: 'max_attempts', type: 'int', default: 3 },
        { name: 'scheduled_at', type: 'timestamp', isNullable: true },
        { name: 'started_at', type: 'timestamp', isNullable: true },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
        { name: 'last_error', type: 'text', isNullable: true },
        { name: 'worker_id', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('idp_processing_queue', new TableIndex({
      name: 'IDX_idp_queue_org_status_priority',
      columnNames: ['organization_id', 'status', 'priority'],
    }));

    await queryRunner.createIndex('idp_processing_queue', new TableIndex({
      name: 'IDX_idp_queue_org_scheduled',
      columnNames: ['organization_id', 'scheduled_at'],
    }));

    await queryRunner.createTable(new Table({
      name: 'idp_analytics',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'date', type: 'date' },
        { name: 'document_type', type: 'varchar', length: '50' },
        { name: 'documents_received', type: 'int', default: 0 },
        { name: 'documents_processed', type: 'int', default: 0 },
        { name: 'documents_failed', type: 'int', default: 0 },
        { name: 'documents_manual_review', type: 'int', default: 0 },
        { name: 'documents_auto_posted', type: 'int', default: 0 },
        { name: 'avg_processing_time_ms', type: 'numeric', precision: 10, scale: 2, default: 0 },
        { name: 'avg_ocr_confidence', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'avg_extraction_accuracy', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'auto_processing_rate', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'straight_through_processing_rate', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'total_cost', type: 'numeric', precision: 10, scale: 2, default: 0 },
        { name: 'currency', type: 'varchar', length: '10', default: "'INR'" },
        { name: 'by_source_channel', type: 'jsonb', default: "'{}'" },
        { name: 'by_template', type: 'jsonb', default: "'{}'" },
        { name: 'error_breakdown', type: 'jsonb', default: "'{}'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('idp_analytics', new TableIndex({
      name: 'IDX_idp_analytics_org_date',
      columnNames: ['organization_id', 'date'],
    }));

    await queryRunner.createIndex('idp_analytics', new TableIndex({
      name: 'IDX_idp_analytics_org_doctype',
      columnNames: ['organization_id', 'document_type'],
    }));

    // ==================== PREDICTIVE MAINTENANCE ====================

    await queryRunner.createTable(new Table({
      name: 'asset_health_monitoring',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'asset_id', type: 'varchar', length: '100' },
        { name: 'parameter_name', type: 'varchar', length: '100' },
        { name: 'value', type: 'numeric', precision: 10, scale: 4 },
        { name: 'unit', type: 'varchar', length: '20' },
        { name: 'thresholds', type: 'jsonb', default: "'{}'" },
        { name: 'health_status', type: 'varchar', length: '20', default: "'normal'" },
        { name: 'trend', type: 'numeric', precision: 5, scale: 2, isNullable: true },
        { name: 'metadata', type: 'jsonb', default: "'{}'" },
        { name: 'timestamp', type: 'timestamp' },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('asset_health_monitoring', new TableIndex({
      name: 'IDX_asset_health_org_asset_time',
      columnNames: ['organization_id', 'asset_id', 'timestamp'],
    }));

    await queryRunner.createIndex('asset_health_monitoring', new TableIndex({
      name: 'IDX_asset_health_org_status',
      columnNames: ['organization_id', 'health_status'],
    }));

    await queryRunner.createIndex('asset_health_monitoring', new TableIndex({
      name: 'IDX_asset_health_org_asset_param',
      columnNames: ['organization_id', 'asset_id', 'parameter_name'],
    }));

    await queryRunner.createTable(new Table({
      name: 'failure_predictions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'asset_id', type: 'varchar', length: '100' },
        { name: 'model_id', type: 'varchar', length: '100' },
        { name: 'failure_mode', type: 'varchar', length: '50' },
        { name: 'prediction_date', type: 'date' },
        { name: 'predicted_failure_date', type: 'date' },
        { name: 'probability', type: 'numeric', precision: 5, scale: 2 },
        { name: 'risk_level', type: 'varchar', length: '20' },
        { name: 'confidence', type: 'numeric', precision: 5, scale: 2 },
        { name: 'contributing_factors', type: 'jsonb', default: "'[]'" },
        { name: 'recommended_actions', type: 'jsonb', default: "'[]'" },
        { name: 'impact_assessment', type: 'jsonb', default: "'{}'" },
        { name: 'status', type: 'varchar', length: '30', default: "'active'" },
        { name: 'acknowledged_by', type: 'uuid', isNullable: true },
        { name: 'acknowledged_at', type: 'timestamp', isNullable: true },
        { name: 'resolved_by', type: 'uuid', isNullable: true },
        { name: 'resolved_at', type: 'timestamp', isNullable: true },
        { name: 'resolution_notes', type: 'text', isNullable: true },
        { name: 'work_order_created', type: 'boolean', default: false },
        { name: 'work_order_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('failure_predictions', new TableIndex({
      name: 'IDX_failure_pred_org_asset_date',
      columnNames: ['organization_id', 'asset_id', 'prediction_date'],
    }));

    await queryRunner.createIndex('failure_predictions', new TableIndex({
      name: 'IDX_failure_pred_org_risk',
      columnNames: ['organization_id', 'risk_level'],
    }));

    await queryRunner.createIndex('failure_predictions', new TableIndex({
      name: 'IDX_failure_pred_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createTable(new Table({
      name: 'maintenance_optimization',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'asset_id', type: 'varchar', length: '100' },
        { name: 'optimization_type', type: 'varchar', length: '30' },
        { name: 'current_strategy', type: 'jsonb', default: "'{}'" },
        { name: 'optimized_strategy', type: 'jsonb', default: "'{}'" },
        { name: 'condition_monitoring_plan', type: 'jsonb', default: "'{}'" },
        { name: 'roi_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'status', type: 'varchar', length: '30', default: "'proposed'" },
        { name: 'approved_by', type: 'uuid', isNullable: true },
        { name: 'approved_at', type: 'timestamp', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'implemented_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('maintenance_optimization', new TableIndex({
      name: 'IDX_maintenance_opt_org_asset_status',
      columnNames: ['organization_id', 'asset_id', 'status'],
    }));

    await queryRunner.createIndex('maintenance_optimization', new TableIndex({
      name: 'IDX_maintenance_opt_org_type',
      columnNames: ['organization_id', 'optimization_type'],
    }));

    await queryRunner.createTable(new Table({
      name: 'spare_parts_optimization',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'asset_id', type: 'varchar', length: '100' },
        { name: 'part_number', type: 'varchar', length: '100' },
        { name: 'part_name', type: 'varchar', length: '300' },
        { name: 'manufacturer', type: 'varchar', length: '100', isNullable: true },
        { name: 'supplier_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'criticality', type: 'varchar', length: '20' },
        { name: 'failure_data', type: 'jsonb', default: "'{}'" },
        { name: 'current_inventory', type: 'jsonb', default: "'{}'" },
        { name: 'optimized_inventory', type: 'jsonb', default: "'{}'" },
        { name: 'demand_forecast', type: 'jsonb', default: "'{}'" },
        { name: 'stock_status', type: 'varchar', length: '20', default: "'adequate'" },
        { name: 'recommendations', type: 'jsonb', default: "'[]'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'last_reviewed', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('spare_parts_optimization', new TableIndex({
      name: 'IDX_spare_parts_org_asset_part',
      columnNames: ['organization_id', 'asset_id', 'part_number'],
    }));

    await queryRunner.createIndex('spare_parts_optimization', new TableIndex({
      name: 'IDX_spare_parts_org_criticality',
      columnNames: ['organization_id', 'criticality'],
    }));

    await queryRunner.createIndex('spare_parts_optimization', new TableIndex({
      name: 'IDX_spare_parts_org_stock_status',
      columnNames: ['organization_id', 'stock_status'],
    }));

    await queryRunner.createTable(new Table({
      name: 'predictive_work_orders',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'asset_id', type: 'varchar', length: '100' },
        { name: 'wo_number', type: 'varchar', length: '50' },
        { name: 'title', type: 'varchar', length: '300' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'work_type', type: 'varchar', length: '30' },
        { name: 'priority', type: 'varchar', length: '20' },
        { name: 'status', type: 'varchar', length: '20', default: "'open'" },
        { name: 'predicted_failure_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'predictive_insights', type: 'jsonb', default: "'{}'" },
        { name: 'tasks', type: 'jsonb', default: "'[]'" },
        { name: 'scheduling', type: 'jsonb', default: "'{}'" },
        { name: 'cost_estimate', type: 'jsonb', default: "'{}'" },
        { name: 'actuals', type: 'jsonb', default: "'{}'" },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'assigned_to', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('predictive_work_orders', new TableIndex({
      name: 'IDX_predictive_wo_org_asset_status',
      columnNames: ['organization_id', 'asset_id', 'status'],
    }));

    await queryRunner.createIndex('predictive_work_orders', new TableIndex({
      name: 'IDX_predictive_wo_org_priority',
      columnNames: ['organization_id', 'priority'],
    }));

    await queryRunner.createIndex('predictive_work_orders', new TableIndex({
      name: 'IDX_predictive_wo_org_failure',
      columnNames: ['organization_id', 'predicted_failure_id'],
    }));

    await queryRunner.createTable(new Table({
      name: 'asset_reliability_analysis',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'asset_id', type: 'varchar', length: '100' },
        { name: 'analysis_date', type: 'date' },
        { name: 'analysis_period', type: 'varchar', length: '20' },
        { name: 'reliability_metrics', type: 'jsonb', default: "'{}'" },
        { name: 'failure_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'maintenance_performance', type: 'jsonb', default: "'{}'" },
        { name: 'cost_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'improvement_opportunities', type: 'jsonb', default: "'[]'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('asset_reliability_analysis', new TableIndex({
      name: 'IDX_asset_reliability_org_asset_date',
      columnNames: ['organization_id', 'asset_id', 'analysis_date'],
    }));

    // ==================== CASH FLOW OPTIMIZATION ====================

    await queryRunner.createTable(new Table({
      name: 'cash_flow_forecasts',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'forecast_date', type: 'date' },
        { name: 'forecast_type', type: 'varchar', length: '20' },
        { name: 'horizon_days', type: 'int' },
        { name: 'predicted_inflow', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'predicted_outflow', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'net_cash_flow', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'opening_balance', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'predicted_closing_balance', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'confidence_interval_lower', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'confidence_interval_upper', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'confidence_score', type: 'numeric', precision: 5, scale: 2, default: 0 },
        { name: 'model_version', type: 'varchar', length: '50' },
        { name: 'inflow_breakdown', type: 'jsonb', default: "'{}'" },
        { name: 'outflow_breakdown', type: 'jsonb', default: "'{}'" },
        { name: 'scenario_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'key_drivers', type: 'jsonb', default: "'[]'" },
        { name: 'status', type: 'varchar', length: '20', default: "'pending'" },
        { name: 'actual_inflow', type: 'numeric', precision: 14, scale: 2, isNullable: true },
        { name: 'actual_outflow', type: 'numeric', precision: 14, scale: 2, isNullable: true },
        { name: 'actual_closing_balance', type: 'numeric', precision: 14, scale: 2, isNullable: true },
        { name: 'accuracy_pct', type: 'numeric', precision: 5, scale: 2, isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('cash_flow_forecasts', new TableIndex({
      name: 'IDX_cash_flow_forecasts_org_date',
      columnNames: ['organization_id', 'forecast_date'],
    }));

    await queryRunner.createIndex('cash_flow_forecasts', new TableIndex({
      name: 'IDX_cash_flow_forecasts_org_type',
      columnNames: ['organization_id', 'forecast_type'],
    }));

    await queryRunner.createIndex('cash_flow_forecasts', new TableIndex({
      name: 'IDX_cash_flow_forecasts_org_model',
      columnNames: ['organization_id', 'model_version'],
    }));

    await queryRunner.createTable(new Table({
      name: 'working_capital_optimization',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'analysis_date', type: 'date' },
        { name: 'analysis_period', type: 'varchar', length: '30' },
        { name: 'current_metrics', type: 'jsonb', default: "'{}'" },
        { name: 'target_metrics', type: 'jsonb', default: "'{}'" },
        { name: 'benchmarks', type: 'jsonb', default: "'{}'" },
        { name: 'gap_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'recommendations', type: 'jsonb', default: "'[]'" },
        { name: 'payables_optimization', type: 'jsonb', default: "'{}'" },
        { name: 'receivables_optimization', type: 'jsonb', default: "'{}'" },
        { name: 'inventory_optimization', type: 'jsonb', default: "'{}'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('working_capital_optimization', new TableIndex({
      name: 'IDX_wcap_opt_org_date',
      columnNames: ['organization_id', 'analysis_date'],
    }));

    await queryRunner.createIndex('working_capital_optimization', new TableIndex({
      name: 'IDX_wcap_opt_org_period',
      columnNames: ['organization_id', 'analysis_period'],
    }));

    await queryRunner.createTable(new Table({
      name: 'payment_schedules',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'supplier_id', type: 'varchar', length: '100' },
        { name: 'supplier_name', type: 'varchar', length: '300', isNullable: true },
        { name: 'invoice_id', type: 'varchar', length: '100' },
        { name: 'invoice_number', type: 'varchar', length: '100' },
        { name: 'invoice_date', type: 'date' },
        { name: 'due_date', type: 'date' },
        { name: 'amount', type: 'numeric', precision: 14, scale: 2 },
        { name: 'currency', type: 'varchar', length: '10', default: "'INR'" },
        { name: 'scheduled_date', type: 'date' },
        { name: 'schedule_type', type: 'varchar', length: '30' },
        { name: 'optimization', type: 'jsonb', default: "'{}'" },
        { name: 'status', type: 'varchar', length: '20', default: "'scheduled'" },
        { name: 'payment_details', type: 'jsonb', default: "'{}'" },
        { name: 'paid_date', type: 'date', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('payment_schedules', new TableIndex({
      name: 'IDX_payment_sched_org_date',
      columnNames: ['organization_id', 'scheduled_date'],
    }));

    await queryRunner.createIndex('payment_schedules', new TableIndex({
      name: 'IDX_payment_sched_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createIndex('payment_schedules', new TableIndex({
      name: 'IDX_payment_sched_org_supplier',
      columnNames: ['organization_id', 'supplier_id'],
    }));

    await queryRunner.createTable(new Table({
      name: 'cash_positions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'date', type: 'date' },
        { name: 'account_id', type: 'varchar', length: '100' },
        { name: 'account_name', type: 'varchar', length: '200' },
        { name: 'account_type', type: 'varchar', length: '20' },
        { name: 'bank_name', type: 'varchar', length: '100', isNullable: true },
        { name: 'currency', type: 'varchar', length: '10', default: "'INR'" },
        { name: 'opening_balance', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'total_inflows', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'total_outflows', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'closing_balance', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'available_balance', type: 'numeric', precision: 14, scale: 2, default: 0 },
        { name: 'inflow_breakdown', type: 'jsonb', default: "'{}'" },
        { name: 'outflow_breakdown', type: 'jsonb', default: "'{}'" },
        { name: 'pending_transactions', type: 'jsonb', default: "'{}'" },
        { name: 'is_reconciled', type: 'boolean', default: false },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('cash_positions', new TableIndex({
      name: 'IDX_cash_positions_org_date',
      columnNames: ['organization_id', 'date'],
    }));

    await queryRunner.createIndex('cash_positions', new TableIndex({
      name: 'IDX_cash_positions_org_account',
      columnNames: ['organization_id', 'account_id'],
    }));

    await queryRunner.createTable(new Table({
      name: 'financing_optimization',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'analysis_date', type: 'date' },
        { name: 'current_debt', type: 'jsonb', default: "'{}'" },
        { name: 'optimization_opportunities', type: 'jsonb', default: "'[]'" },
        { name: 'facility_analysis', type: 'jsonb', default: "'[]'" },
        { name: 'hedging_analysis', type: 'jsonb', default: "'{}'" },
        { name: 'liquidity_buffer', type: 'jsonb', default: "'{}'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('financing_optimization', new TableIndex({
      name: 'IDX_financing_opt_org_date',
      columnNames: ['organization_id', 'analysis_date'],
    }));

    await queryRunner.createTable(new Table({
      name: 'cash_flow_scenarios',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'scenario_name', type: 'varchar', length: '200' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'scenario_type', type: 'varchar', length: '30' },
        { name: 'assumptions', type: 'jsonb', default: "'{}'" },
        { name: 'projections', type: 'jsonb', default: "'[]'" },
        { name: 'key_metrics', type: 'jsonb', default: "'{}'" },
        { name: 'is_active', type: 'boolean', default: false },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('cash_flow_scenarios', new TableIndex({
      name: 'IDX_cash_flow_scenarios_org_name',
      columnNames: ['organization_id', 'scenario_name'],
    }));

    await queryRunner.createIndex('cash_flow_scenarios', new TableIndex({
      name: 'IDX_cash_flow_scenarios_org_created',
      columnNames: ['organization_id', 'created_at'],
    }));

    // ==================== ADVANCED REPORTING ====================

    await queryRunner.createTable(new Table({
      name: 'report_definitions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'code', type: 'varchar', length: '50' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'category', type: 'varchar', length: '50' },
        { name: 'report_type', type: 'varchar', length: '30' },
        { name: 'data_source', type: 'jsonb', default: "'{}'" },
        { name: 'columns', type: 'jsonb', default: "'[]'" },
        { name: 'visualizations', type: 'jsonb', default: "'[]'" },
        { name: 'parameters', type: 'jsonb', default: "'[]'" },
        { name: 'scheduling', type: 'jsonb', default: "'{}'" },
        { name: 'permissions', type: 'jsonb', default: "'{}'" },
        { name: 'cache', type: 'jsonb', default: "'{}'" },
        { name: 'version', type: 'int', default: 1 },
        { name: 'status', type: 'varchar', length: '30', default: "'draft'" },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'published_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('report_definitions', new TableIndex({
      name: 'IDX_report_defs_org_category',
      columnNames: ['organization_id', 'category'],
    }));

    await queryRunner.createIndex('report_definitions', new TableIndex({
      name: 'IDX_report_defs_org_public',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createIndex('report_definitions', new TableIndex({
      name: 'UQ_report_defs_org_code',
      columnNames: ['organization_id', 'code'],
      isUnique: true,
    }));

    await queryRunner.createTable(new Table({
      name: 'report_executions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'report_id', type: 'varchar', length: '100' },
        { name: 'parameters', type: 'jsonb', default: "'{}'" },
        { name: 'status', type: 'varchar', length: '30', default: "'pending'" },
        { name: 'result', type: 'jsonb', default: "'{}'" },
        { name: 'exports', type: 'jsonb', default: "'[]'" },
        { name: 'error', type: 'jsonb', default: "'{}'" },
        { name: 'triggered_by', type: 'varchar', length: '50', isNullable: true },
        { name: 'executed_by', type: 'uuid', isNullable: true },
        { name: 'executed_at', type: 'timestamp' },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('report_executions', new TableIndex({
      name: 'IDX_report_exec_org_report_time',
      columnNames: ['organization_id', 'report_id', 'executed_at'],
    }));

    await queryRunner.createIndex('report_executions', new TableIndex({
      name: 'IDX_report_exec_org_user_time',
      columnNames: ['organization_id', 'executed_by', 'executed_at'],
    }));

    await queryRunner.createIndex('report_executions', new TableIndex({
      name: 'IDX_report_exec_org_status',
      columnNames: ['organization_id', 'status'],
    }));

    await queryRunner.createTable(new Table({
      name: 'dashboards',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'category', type: 'varchar', length: '50' },
        { name: 'layout', type: 'jsonb', default: "'{}'" },
        { name: 'global_filters', type: 'jsonb', default: "'[]'" },
        { name: 'theme', type: 'jsonb', default: "'{}'" },
        { name: 'is_public', type: 'boolean', default: false },
        { name: 'owner_id', type: 'uuid' },
        { name: 'sharing', type: 'jsonb', default: "'{}'" },
        { name: 'view_count', type: 'int', default: 0 },
        { name: 'favorite_count', type: 'int', default: 0 },
        { name: 'status', type: 'varchar', length: '30', default: "'draft'" },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'last_viewed_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createIndex('dashboards', new TableIndex({
      name: 'IDX_dashboards_org_owner',
      columnNames: ['organization_id', 'owner_id'],
    }));

    await queryRunner.createIndex('dashboards', new TableIndex({
      name: 'IDX_dashboards_org_public',
      columnNames: ['organization_id', 'is_public'],
    }));

    await queryRunner.createTable(new Table({
      name: 'kpi_definitions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'code', type: 'varchar', length: '50' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'category', type: 'varchar', length: '50' },
        { name: 'kpi_type', type: 'varchar', length: '30' },
        { name: 'formula', type: 'jsonb', default: "'{}'" },
        { name: 'targets', type: 'jsonb', default: "'{}'" },
        { name: 'visualization', type: 'jsonb', default: "'{}'" },
        { name: 'calculation', type: 'jsonb', default: "'{}'" },
        { name: 'alerts', type: 'jsonb', default: "'{}'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'owner_id', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('kpi_definitions', new TableIndex({
      name: 'IDX_kpi_defs_org_category',
      columnNames: ['organization_id', 'category'],
    }));

    await queryRunner.createIndex('kpi_definitions', new TableIndex({
      name: 'IDX_kpi_defs_org_frequency',
      columnNames: ['organization_id', 'kpi_type'],
    }));

    await queryRunner.createIndex('kpi_definitions', new TableIndex({
      name: 'UQ_kpi_defs_org_code',
      columnNames: ['organization_id', 'code'],
      isUnique: true,
    }));

    await queryRunner.createTable(new Table({
      name: 'kpi_values',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'kpi_id', type: 'varchar', length: '100' },
        { name: 'period', type: 'varchar', length: '20' },
        { name: 'period_start', type: 'date' },
        { name: 'period_end', type: 'date' },
        { name: 'value', type: 'numeric', precision: 14, scale: 4 },
        { name: 'target_value', type: 'numeric', precision: 14, scale: 4, isNullable: true },
        { name: 'variance_pct', type: 'numeric', precision: 5, scale: 2, isNullable: true },
        { name: 'status', type: 'varchar', length: '20', isNullable: true },
        { name: 'dimension_values', type: 'jsonb', default: "'{}'" },
        { name: 'metadata', type: 'jsonb', default: "'{}'" },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('kpi_values', new TableIndex({
      name: 'IDX_kpi_values_org_kpi_period',
      columnNames: ['organization_id', 'kpi_id', 'period'],
    }));

    await queryRunner.createIndex('kpi_values', new TableIndex({
      name: 'IDX_kpi_values_org_period',
      columnNames: ['organization_id', 'period'],
    }));

    await queryRunner.createTable(new Table({
      name: 'scheduled_reports',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'report_id', type: 'varchar', length: '100' },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'parameters', type: 'jsonb', default: "'{}'" },
        { name: 'frequency', type: 'varchar', length: '30' },
        { name: 'cron_expression', type: 'varchar', length: '100', isNullable: true },
        { name: 'timezone', type: 'varchar', length: '50', default: "'UTC'" },
        { name: 'delivery', type: 'jsonb', default: "'{}'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'last_run', type: 'timestamp', isNullable: true },
        { name: 'next_run', type: 'timestamp', isNullable: true },
        { name: 'run_count', type: 'int', default: 0 },
        { name: 'failure_count', type: 'int', default: 0 },
        { name: 'last_failure', type: 'timestamp', isNullable: true },
        { name: 'last_error', type: 'text', isNullable: true },
        { name: 'created_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('scheduled_reports', new TableIndex({
      name: 'IDX_scheduled_reports_org_report_active',
      columnNames: ['organization_id', 'report_id', 'is_active'],
    }));

    await queryRunner.createIndex('scheduled_reports', new TableIndex({
      name: 'IDX_scheduled_reports_org_next_run',
      columnNames: ['organization_id', 'next_run'],
    }));

    await queryRunner.createTable(new Table({
      name: 'report_subscriptions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
        { name: 'organization_id', type: 'varchar', length: '100' },
        { name: 'user_id', type: 'varchar', length: '100' },
        { name: 'report_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'dashboard_id', type: 'varchar', length: '100', isNullable: true },
        { name: 'subscription_type', type: 'varchar', length: '20' },
        { name: 'preferences', type: 'jsonb', default: "'{}'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
      ],
    }), true);

    await queryRunner.createIndex('report_subscriptions', new TableIndex({
      name: 'IDX_report_subs_org_user',
      columnNames: ['organization_id', 'user_id'],
    }));

    await queryRunner.createIndex('report_subscriptions', new TableIndex({
      name: 'IDX_report_subs_org_report',
      columnNames: ['organization_id', 'report_id'],
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop tables in reverse order
    await queryRunner.dropTable('report_subscriptions');
    await queryRunner.dropTable('scheduled_reports');
    await queryRunner.dropTable('kpi_values');
    await queryRunner.dropTable('kpi_definitions');
    await queryRunner.dropTable('dashboards');
    await queryRunner.dropTable('report_executions');
    await queryRunner.dropTable('report_definitions');
    
    await queryRunner.dropTable('cash_flow_scenarios');
    await queryRunner.dropTable('financing_optimization');
    await queryRunner.dropTable('cash_positions');
    await queryRunner.dropTable('payment_schedules');
    await queryRunner.dropTable('working_capital_optimization');
    await queryRunner.dropTable('cash_flow_forecasts');
    
    await queryRunner.dropTable('asset_reliability_analysis');
    await queryRunner.dropTable('predictive_work_orders');
    await queryRunner.dropTable('spare_parts_optimization');
    await queryRunner.dropTable('maintenance_optimization');
    await queryRunner.dropTable('failure_predictions');
    await queryRunner.dropTable('asset_health_monitoring');
    
    await queryRunner.dropTable('idp_analytics');
    await queryRunner.dropTable('idp_processing_queue');
    await queryRunner.dropTable('idp_extraction_models');
    await queryRunner.dropTable('idp_document_classifications');
    await queryRunner.dropTable('idp_validation_rules');
    await queryRunner.dropTable('idp_ocr_engines');
    await queryRunner.dropTable('idp_document_templates');
    await queryRunner.dropTable('idp_processing_jobs');
    
    await queryRunner.dropTable('category_taxonomy');
    await queryRunner.dropTable('supplier_concentration_analysis');
    await queryRunner.dropTable('spend_forecasts');
    await queryRunner.dropTable('maverick_spend_detection');
    await queryRunner.dropTable('savings_tracking');
    await queryRunner.dropTable('category_strategies');
    await queryRunner.dropTable('spend_cube');
    
    await queryRunner.dropTable('supplier_market_intelligence');
    await queryRunner.dropTable('supplier_risk_signals');
    await queryRunner.dropTable('supplier_scorecards');
    await queryRunner.dropTable('supplier_intelligence_profiles');
  }
}