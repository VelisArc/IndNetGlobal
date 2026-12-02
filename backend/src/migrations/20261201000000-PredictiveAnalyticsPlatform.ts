import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class PredictiveAnalyticsPlatform20261201000000 implements MigrationInterface {
  name = 'PredictiveAnalyticsPlatform20261201000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Enable UUID extension
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    // ============================================================
    // Predictive Models
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'predictive_models',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'model_type', type: 'varchar', length: '50', isNullable: false },
          { name: 'framework', type: 'varchar', length: '50', isNullable: false },
          { name: 'framework_version', type: 'varchar', length: '50', isNullable: true },
          { name: 'hyperparameters', type: 'jsonb', isNullable: true },
          { name: 'feature_config', type: 'jsonb', isNullable: true },
          { name: 'training_data_config', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'varchar', length: '20', isNullable: false, default: "'draft'" },
          { name: 'model_artifact', type: 'jsonb', isNullable: true },
          { name: 'evaluation_metrics', type: 'jsonb', isNullable: true },
          { name: 'shap_config', type: 'jsonb', isNullable: true },
          { name: 'deployed_at', type: 'timestamp', isNullable: true },
          { name: 'deployed_by', type: 'uuid', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('predictive_models', new TableIndex({ name: 'IDX_predictive_models_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('predictive_models', new TableIndex({ name: 'IDX_predictive_models_org_type', columnNames: ['organization_id', 'model_type'] }));

    // ============================================================
    // Model Training Runs
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'model_training_runs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'model_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'varchar', length: '20', isNullable: false, default: "'pending'" },
          { name: 'training_config', type: 'jsonb', isNullable: true },
          { name: 'training_metrics', type: 'jsonb', isNullable: true },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'triggered_by', type: 'uuid', isNullable: true },
          { name: 'started_at', type: 'timestamp', isNullable: true },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('model_training_runs', new TableIndex({ name: 'IDX_model_training_runs_org_model_status', columnNames: ['organization_id', 'model_id', 'status'] }));
    await queryRunner.createIndex('model_training_runs', new TableIndex({ name: 'IDX_model_training_runs_model_started', columnNames: ['model_id', 'started_at'] }));

    await queryRunner.createForeignKey(
      'model_training_runs',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // ============================================================
    // Model Predictions
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'model_predictions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'model_id', type: 'uuid', isNullable: false },
          { name: 'entity_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'entity_id', type: 'uuid', isNullable: false },
          { name: 'prediction_type', type: 'varchar', length: '50', isNullable: false },
          { name: 'input_features', type: 'jsonb', isNullable: false },
          { name: 'prediction_result', type: 'jsonb', isNullable: false },
          { name: 'shap_explanations', type: 'jsonb', isNullable: true },
          { name: 'confidence_score', type: 'decimal', precision: 10, scale: 6, isNullable: true },
          { name: 'actual_value', type: 'decimal', precision: 18, scale: 4, isNullable: true },
          { name: 'actual_timestamp', type: 'timestamp', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('model_predictions', new TableIndex({ name: 'IDX_model_predictions_org_model_created', columnNames: ['organization_id', 'model_id', 'created_at'] }));
    await queryRunner.createIndex('model_predictions', new TableIndex({ name: 'IDX_model_predictions_org_entity', columnNames: ['organization_id', 'entity_type', 'entity_id'] }));
    await queryRunner.createIndex('model_predictions', new TableIndex({ name: 'IDX_model_predictions_model_type', columnNames: ['model_id', 'prediction_type'] }));

    await queryRunner.createForeignKey(
      'model_predictions',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // ============================================================
    // Demand Forecasts
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'demand_forecasts',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'warehouse_id', type: 'uuid', isNullable: true },
          { name: 'forecast_date', type: 'date', isNullable: false },
          { name: 'predicted_demand', type: 'decimal', precision: 18, scale: 4, isNullable: false },
          { name: 'lower_bound', type: 'decimal', precision: 18, scale: 4, isNullable: true },
          { name: 'upper_bound', type: 'decimal', precision: 18, scale: 4, isNullable: true },
          { name: 'mape', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'bias', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'model_features', type: 'jsonb', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'granularity', type: 'varchar', length: '50', isNullable: false, default: "'daily'" },
          { name: 'horizon_days', type: 'int', isNullable: false, default: 1 },
          { name: 'generated_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('demand_forecasts', new TableIndex({ name: 'IDX_demand_forecasts_org_product_date', columnNames: ['organization_id', 'product_id', 'forecast_date'] }));
    await queryRunner.createIndex('demand_forecasts', new TableIndex({ name: 'IDX_demand_forecasts_org_warehouse_date', columnNames: ['organization_id', 'warehouse_id', 'forecast_date'] }));
    await queryRunner.createIndex('demand_forecasts', new TableIndex({ name: 'IDX_demand_forecasts_product_date', columnNames: ['product_id', 'forecast_date'] }));

    await queryRunner.createForeignKey(
      'demand_forecasts',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // ============================================================
    // Spend Predictions
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'spend_predictions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'category_id', type: 'uuid', isNullable: true },
          { name: 'prediction_period', type: 'date', isNullable: false },
          { name: 'predicted_spend', type: 'decimal', precision: 18, scale: 2, isNullable: false },
          { name: 'lower_bound', type: 'decimal', precision: 18, scale: 2, isNullable: true },
          { name: 'upper_bound', type: 'decimal', precision: 18, scale: 2, isNullable: true },
          { name: 'mape', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'breakdown', type: 'jsonb', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('spend_predictions', new TableIndex({ name: 'IDX_spend_predictions_org_category_period', columnNames: ['organization_id', 'category_id', 'prediction_period'] }));
    await queryRunner.createIndex('spend_predictions', new TableIndex({ name: 'IDX_spend_predictions_org_period', columnNames: ['organization_id', 'prediction_period'] }));

    await queryRunner.createForeignKey(
      'spend_predictions',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // ============================================================
    // Supplier Risk Predictions
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'supplier_risk_predictions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: false },
          { name: 'risk_score', type: 'int', isNullable: false },
          { name: 'risk_level', type: 'varchar', length: '20', isNullable: false },
          { name: 'risk_factors', type: 'jsonb', isNullable: false },
          { name: 'contributing_signals', type: 'jsonb', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'valid_until', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('supplier_risk_predictions', new TableIndex({ name: 'IDX_supplier_risk_org_supplier_created', columnNames: ['organization_id', 'supplier_id', 'created_at'] }));
    await queryRunner.createIndex('supplier_risk_predictions', new TableIndex({ name: 'IDX_supplier_risk_org_level', columnNames: ['organization_id', 'risk_level'] }));

    await queryRunner.createForeignKey(
      'supplier_risk_predictions',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // ============================================================
    // Anomaly Detections
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'anomaly_detections',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'entity_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'entity_id', type: 'uuid', isNullable: false },
          { name: 'anomaly_type', type: 'varchar', length: '50', isNullable: false },
          { name: 'severity', type: 'varchar', length: '20', isNullable: false },
          { name: 'anomaly_score', type: 'decimal', precision: 10, scale: 4, isNullable: false },
          { name: 'threshold', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'expected_pattern', type: 'jsonb', isNullable: false },
          { name: 'actual_pattern', type: 'jsonb', isNullable: false },
          { name: 'contributing_features', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'varchar', length: '20', isNullable: false, default: "'open'" },
          { name: 'assigned_to', type: 'uuid', isNullable: true },
          { name: 'acknowledged_by', type: 'uuid', isNullable: true },
          { name: 'acknowledged_at', type: 'timestamp', isNullable: true },
          { name: 'resolution_notes', type: 'text', isNullable: true },
          { name: 'resolved_at', type: 'timestamp', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'detected_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('anomaly_detections', new TableIndex({ name: 'IDX_anomaly_detections_org_entity_detected', columnNames: ['organization_id', 'entity_type', 'entity_id', 'detected_at'] }));
    await queryRunner.createIndex('anomaly_detections', new TableIndex({ name: 'IDX_anomaly_detections_org_type_severity', columnNames: ['organization_id', 'anomaly_type', 'severity'] }));
    await queryRunner.createIndex('anomaly_detections', new TableIndex({ name: 'IDX_anomaly_detections_org_status', columnNames: ['organization_id', 'status'] }));

    await queryRunner.createForeignKey(
      'anomaly_detections',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // ============================================================
    // Price Optimization Recommendations
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'price_optimization_recommendations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'current_price', type: 'decimal', precision: 18, scale: 4, isNullable: false },
          { name: 'recommended_price', type: 'decimal', precision: 18, scale: 4, isNullable: false },
          { name: 'expected_volume_change_pct', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'expected_revenue_change_pct', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'expected_margin_change_pct', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'price_elasticity', type: 'jsonb', isNullable: false },
          { name: 'competitor_analysis', type: 'jsonb', isNullable: true },
          { name: 'demand_forecast', type: 'jsonb', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'status', type: 'varchar', length: '20', isNullable: false, default: "'pending'" },
          { name: 'reviewed_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamp', isNullable: true },
          { name: 'review_notes', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('price_optimization_recommendations', new TableIndex({ name: 'IDX_price_opt_org_product_created', columnNames: ['organization_id', 'product_id', 'created_at'] }));
    await queryRunner.createIndex('price_optimization_recommendations', new TableIndex({ name: 'IDX_price_opt_org_status', columnNames: ['organization_id', 'status'] }));

    await queryRunner.createForeignKey(
      'price_optimization_recommendations',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // ============================================================
    // Lead Time Predictions
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'lead_time_predictions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: false },
          { name: 'predicted_lead_time_days', type: 'int', isNullable: false },
          { name: 'lower_bound_days', type: 'int', isNullable: true },
          { name: 'upper_bound_days', type: 'int', isNullable: true },
          { name: 'confidence_level', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'influencing_factors', type: 'jsonb', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'prediction_date', type: 'date', isNullable: false },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('lead_time_predictions', new TableIndex({ name: 'IDX_lead_time_org_product_supplier_date', columnNames: ['organization_id', 'product_id', 'supplier_id', 'prediction_date'] }));
    await queryRunner.createIndex('lead_time_predictions', new TableIndex({ name: 'IDX_lead_time_org_supplier_date', columnNames: ['organization_id', 'supplier_id', 'prediction_date'] }));

    await queryRunner.createForeignKey(
      'lead_time_predictions',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // ============================================================
    // Inventory Optimization Recommendations
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'inventory_optimization_recommendations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'warehouse_id', type: 'uuid', isNullable: false },
          { name: 'recommendation_type', type: 'varchar', length: '50', isNullable: false },
          { name: 'current_value', type: 'decimal', precision: 18, scale: 4, isNullable: false },
          { name: 'recommended_value', type: 'decimal', precision: 18, scale: 4, isNullable: false },
          { name: 'expected_cost_savings', type: 'decimal', precision: 18, scale: 2, isNullable: true },
          { name: 'service_level_target', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'rationale', type: 'jsonb', isNullable: false },
          { name: 'simulation_results', type: 'jsonb', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'status', type: 'varchar', length: '20', isNullable: false, default: "'pending'" },
          { name: 'reviewed_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('inventory_optimization_recommendations', new TableIndex({ name: 'IDX_inv_opt_org_product_warehouse_created', columnNames: ['organization_id', 'product_id', 'warehouse_id', 'created_at'] }));
    await queryRunner.createIndex('inventory_optimization_recommendations', new TableIndex({ name: 'IDX_inv_opt_org_type', columnNames: ['organization_id', 'recommendation_type'] }));

    await queryRunner.createForeignKey(
      'inventory_optimization_recommendations',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    // ============================================================
    // Model Performance Tracking
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'model_performance_tracking',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'model_id', type: 'uuid', isNullable: false },
          { name: 'tracking_date', type: 'date', isNullable: false },
          { name: 'accuracy', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'precision', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'recall', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'f1_score', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'mape', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'rmse', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'predictions_count', type: 'int', isNullable: true },
          { name: 'correct_predictions', type: 'int', isNullable: true },
          { name: 'drift_metrics', type: 'jsonb', isNullable: true },
          { name: 'feature_importance', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('model_performance_tracking', new TableIndex({ name: 'IDX_model_perf_org_model_date', columnNames: ['organization_id', 'model_id', 'tracking_date'] }));
    await queryRunner.createIndex('model_performance_tracking', new TableIndex({ name: 'IDX_model_perf_model_date', columnNames: ['model_id', 'tracking_date'] }));

    await queryRunner.createForeignKey(
      'model_performance_tracking',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    // ============================================================
    // What-If Scenarios
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'what_if_scenarios',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'scenario_type', type: 'varchar', length: '50', isNullable: false },
          { name: 'base_parameters', type: 'jsonb', isNullable: false },
          { name: 'scenario_parameters', type: 'jsonb', isNullable: false },
          { name: 'simulation_results', type: 'jsonb', isNullable: true },
          { name: 'comparison_metrics', type: 'jsonb', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('what_if_scenarios', new TableIndex({ name: 'IDX_what_if_org_type_created', columnNames: ['organization_id', 'scenario_type', 'created_at'] }));

    // ============================================================
    // Predictive Alerts
    // ============================================================
    await queryRunner.createTable(
      new Table({
        name: 'predictive_alerts',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'alert_type', type: 'varchar', length: '50', isNullable: false },
          { name: 'entity_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'entity_id', type: 'uuid', isNullable: false },
          { name: 'severity', type: 'varchar', length: '20', isNullable: false },
          { name: 'title', type: 'text', isNullable: false },
          { name: 'message', type: 'text', isNullable: false },
          { name: 'details', type: 'jsonb', isNullable: true },
          { name: 'recommended_actions', type: 'jsonb', isNullable: true },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'status', type: 'varchar', length: '20', isNullable: false, default: "'active'" },
          { name: 'acknowledged_by', type: 'uuid', isNullable: true },
          { name: 'acknowledged_at', type: 'timestamp', isNullable: true },
          { name: 'resolved_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('predictive_alerts', new TableIndex({ name: 'IDX_predictive_alerts_org_type_status_created', columnNames: ['organization_id', 'alert_type', 'status', 'created_at'] }));
    await queryRunner.createIndex('predictive_alerts', new TableIndex({ name: 'IDX_predictive_alerts_org_severity_created', columnNames: ['organization_id', 'severity', 'created_at'] }));

    await queryRunner.createForeignKey(
      'predictive_alerts',
      new TableForeignKey({
        columnNames: ['model_id'],
        referencedTableName: 'predictive_models',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('predictive_alerts');
    await queryRunner.dropTable('what_if_scenarios');
    await queryRunner.dropTable('model_performance_tracking');
    await queryRunner.dropTable('inventory_optimization_recommendations');
    await queryRunner.dropTable('lead_time_predictions');
    await queryRunner.dropTable('price_optimization_recommendations');
    await queryRunner.dropTable('anomaly_detections');
    await queryRunner.dropTable('supplier_risk_predictions');
    await queryRunner.dropTable('spend_predictions');
    await queryRunner.dropTable('demand_forecasts');
    await queryRunner.dropTable('model_predictions');
    await queryRunner.dropTable('model_training_runs');
    await queryRunner.dropTable('predictive_models');
  }
}