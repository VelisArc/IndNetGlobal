import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class EcosystemExpansionPhase120261129300000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // ==================== AI INTELLIGENCE TABLES ====================

    await queryRunner.createTable(
      new Table({
        name: 'ai_models',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: [
            'demand_forecasting', 'spend_prediction', 'supplier_risk', 'anomaly_detection',
            'price_optimization', 'lead_time_prediction', 'inventory_optimization',
            'category_classification', 'contract_analysis', 'fraud_detection', 'churn_prediction', 'custom'
          ], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'framework', type: 'enum', enum: [
            'pytorch', 'tensorflow', 'scikit_learn', 'xgboost', 'lightgbm', 'prophet',
            'statsmodels', 'custom', 'huggingface', 'onnx'
          ], isNullable: false },
          { name: 'status', type: 'enum', enum: ['draft', 'training', 'trained', 'deployed', 'deprecated', 'failed'], default: "'draft'" },
          { name: 'hyperparameters', type: 'jsonb', isNullable: true },
          { name: 'feature_config', type: 'jsonb', isNullable: true },
          { name: 'training_config', type: 'jsonb', isNullable: true },
          { name: 'metrics', type: 'jsonb', isNullable: true },
          { name: 'validation_metrics', type: 'jsonb', isNullable: true },
          { name: 'model_path', type: 'text', isNullable: true },
          { name: 'artifact_path', type: 'text', isNullable: true },
          { name: 'version', type: 'int', default: 1 },
          { name: 'parent_model_id', type: 'uuid', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'deployed_by', type: 'uuid', isNullable: true },
          { name: 'deployed_at', type: 'timestamptz', isNullable: true },
          { name: 'training_started_at', type: 'timestamptz', isNullable: true },
          { name: 'training_completed_at', type: 'timestamptz', isNullable: true },
          { name: 'training_duration_seconds', type: 'int', isNullable: true },
          { name: 'training_logs', type: 'jsonb', isNullable: true },
          { name: 'is_active', type: 'boolean', default: false },
          { name: 'is_default', type: 'boolean', default: false },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('ai_models', new TableIndex({ name: 'IDX_ai_models_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('ai_models', new TableIndex({ name: 'IDX_ai_models_org_type', columnNames: ['organization_id', 'type'] }));
    await queryRunner.createForeignKey('ai_models', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('ai_models', new TableForeignKey({
      columnNames: ['parent_model_id'], referencedTableName: 'ai_models', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'ai_predictions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'model_id', type: 'uuid', isNullable: false },
          { name: 'target_type', type: 'enum', enum: [
            'product', 'supplier', 'purchase_order', 'inventory_item', 'category',
            'organization', 'contract', 'shipment', 'invoice', 'custom'
          ], isNullable: false },
          { name: 'target_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'enum', enum: ['pending', 'processing', 'completed', 'failed', 'expired'], default: "'pending'" },
          { name: 'input_features', type: 'jsonb', isNullable: true },
          { name: 'prediction_result', type: 'jsonb', isNullable: true },
          { name: 'confidence_score', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'explanation', type: 'jsonb', isNullable: true },
          { name: 'shap_values', type: 'jsonb', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'completed_at', type: 'timestamptz', isNullable: true },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'retry_count', type: 'int', default: 0 },
          { name: 'requested_by', type: 'uuid', isNullable: true },
          { name: 'is_batch', type: 'boolean', default: false },
          { name: 'batch_id', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('ai_predictions', new TableIndex({ name: 'IDX_ai_predictions_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('ai_predictions', new TableIndex({ name: 'IDX_ai_predictions_org_target', columnNames: ['organization_id', 'target_type', 'target_id'] }));
    await queryRunner.createIndex('ai_predictions', new TableIndex({ name: 'IDX_ai_predictions_model_created', columnNames: ['model_id', 'created_at'] }));
    await queryRunner.createForeignKey('ai_predictions', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('ai_predictions', new TableForeignKey({
      columnNames: ['model_id'], referencedTableName: 'ai_models', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'ai_anomalies',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'category', type: 'enum', enum: [
            'spend_spike', 'spend_drop', 'delivery_delay', 'quality_degradation',
            'supplier_behavior', 'inventory_anomaly', 'price_anomaly', 'fraud_indicator',
            'compliance_violation', 'contract_deviation', 'demand_shift',
            'lead_time_variance', 'payment_anomaly', 'user_behavior', 'system_performance', 'custom'
          ], isNullable: false },
          { name: 'severity', type: 'enum', enum: ['low', 'medium', 'high', 'critical'], isNullable: false },
          { name: 'status', type: 'enum', enum: ['open', 'investigating', 'resolved', 'false_positive', 'suppressed'], default: "'open'" },
          { name: 'title', type: 'varchar', length: '500', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'target_type', type: 'varchar', length: '100', isNullable: true },
          { name: 'target_id', type: 'uuid', isNullable: true },
          { name: 'anomaly_score', type: 'decimal', precision: 10, scale: 4, isNullable: false },
          { name: 'expected_value', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'actual_value', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'deviation_percentage', type: 'decimal', precision: 10, scale: 4, isNullable: true },
          { name: 'context_data', type: 'jsonb', isNullable: true },
          { name: 'contributing_factors', type: 'jsonb', isNullable: true },
          { name: 'recommended_actions', type: 'jsonb', isNullable: true },
          { name: 'assigned_to', type: 'uuid', isNullable: true },
          { name: 'acknowledged_at', type: 'timestamptz', isNullable: true },
          { name: 'acknowledged_by', type: 'uuid', isNullable: true },
          { name: 'resolved_at', type: 'timestamptz', isNullable: true },
          { name: 'resolved_by', type: 'uuid', isNullable: true },
          { name: 'resolution_notes', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('ai_anomalies', new TableIndex({ name: 'IDX_ai_anomalies_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('ai_anomalies', new TableIndex({ name: 'IDX_ai_anomalies_org_severity', columnNames: ['organization_id', 'severity'] }));
    await queryRunner.createIndex('ai_anomalies', new TableIndex({ name: 'IDX_ai_anomalies_org_category', columnNames: ['organization_id', 'category'] }));
    await queryRunner.createIndex('ai_anomalies', new TableIndex({ name: 'IDX_ai_anomalies_target', columnNames: ['target_type', 'target_id'] }));
    await queryRunner.createForeignKey('ai_anomalies', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('ai_anomalies', new TableForeignKey({
      columnNames: ['model_id'], referencedTableName: 'ai_models', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'ai_recommendations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'model_id', type: 'uuid', isNullable: true },
          { name: 'type', type: 'enum', enum: [
            'reorder', 'supplier_switch', 'price_negotiation', 'inventory_transfer',
            'contract_renewal', 'spend_consolidation', 'category_expansion',
            'risk_mitigation', 'process_optimization', 'compliance_action',
            'sustainability_improvement', 'demand_shaping', 'warehouse_optimization',
            'payment_terms', 'custom'
          ], isNullable: false },
          { name: 'priority', type: 'enum', enum: ['low', 'medium', 'high', 'urgent'], isNullable: false },
          { name: 'status', type: 'enum', enum: ['pending', 'reviewing', 'approved', 'rejected', 'implemented', 'expired', 'superseded'], default: "'pending'" },
          { name: 'title', type: 'varchar', length: '500', isNullable: false },
          { name: 'description', type: 'text', isNullable: false },
          { name: 'target_type', type: 'varchar', length: '100', isNullable: true },
          { name: 'target_id', type: 'uuid', isNullable: true },
          { name: 'estimated_savings', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'estimated_cost', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'roi_percentage', type: 'decimal', precision: 5, scale: 2, isNullable: true },
          { name: 'confidence_score', type: 'decimal', precision: 10, scale: 4, isNullable: false },
          { name: 'reasoning', type: 'jsonb', isNullable: true },
          { name: 'supporting_data', type: 'jsonb', isNullable: true },
          { name: 'implementation_steps', type: 'jsonb', isNullable: true },
          { name: 'required_resources', type: 'jsonb', isNullable: true },
          { name: 'risk_assessment', type: 'jsonb', isNullable: true },
          { name: 'valid_until', type: 'timestamptz', isNullable: true },
          { name: 'reviewed_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamptz', isNullable: true },
          { name: 'review_notes', type: 'text', isNullable: true },
          { name: 'implemented_by', type: 'uuid', isNullable: true },
          { name: 'implemented_at', type: 'timestamptz', isNullable: true },
          { name: 'implementation_result', type: 'jsonb', isNullable: true },
          { name: 'actual_impact', type: 'jsonb', isNullable: true },
          { name: 'superseded_by_id', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('ai_recommendations', new TableIndex({ name: 'IDX_ai_recommendations_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('ai_recommendations', new TableIndex({ name: 'IDX_ai_recommendations_org_type', columnNames: ['organization_id', 'type'] }));
    await queryRunner.createIndex('ai_recommendations', new TableIndex({ name: 'IDX_ai_recommendations_org_priority', columnNames: ['organization_id', 'priority'] }));
    await queryRunner.createForeignKey('ai_recommendations', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('ai_recommendations', new TableForeignKey({
      columnNames: ['model_id'], referencedTableName: 'ai_models', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('ai_recommendations', new TableForeignKey({
      columnNames: ['superseded_by_id'], referencedTableName: 'ai_recommendations', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    // ==================== TRADE FINANCE TABLES ====================

    await queryRunner.createTable(
      new Table({
        name: 'trade_finance_arrangements',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_type', type: 'enum', enum: [
            'invoice_factoring', 'reverse_factoring', 'supply_chain_finance', 'purchase_order_finance',
            'inventory_finance', 'trade_credit_insurance', 'letter_of_credit', 'bank_guarantee',
            'dynamic_discounting', 'early_payment_program'
          ], isNullable: false },
          { name: 'reference_number', type: 'varchar', length: '200', isNullable: false },
          { name: 'status', type: 'enum', enum: [
            'draft', 'submitted', 'under_review', 'approved', 'rejected', 'active', 'funded',
            'repaid', 'defaulted', 'cancelled', 'expired'
          ], default: "'draft'" },
          { name: 'purchase_order_id', type: 'uuid', isNullable: true },
          { name: 'invoice_id', type: 'uuid', isNullable: true },
          { name: 'supplier_id', type: 'uuid', isNullable: true },
          { name: 'financier_id', type: 'uuid', isNullable: true },
          { name: 'principal_amount', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'funded_amount', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'outstanding_amount', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'repaid_amount', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'interest_rate', type: 'decimal', precision: 5, scale: 4, isNullable: false },
          { name: 'discount_rate', type: 'decimal', precision: 5, scale: 4, isNullable: true },
          { name: 'fee_percentage', type: 'decimal', precision: 5, scale: 4, isNullable: true },
          { name: 'total_fees', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'total_interest', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'tenor_days', type: 'int', isNullable: false },
          { name: 'start_date', type: 'date', isNullable: true },
          { name: 'maturity_date', type: 'date', isNullable: true },
          { name: 'funded_date', type: 'date', isNullable: true },
          { name: 'repaid_date', type: 'date', isNullable: true },
          { name: 'repayment_schedule', type: 'jsonb', isNullable: true },
          { name: 'collateral_details', type: 'jsonb', isNullable: true },
          { name: 'covenants', type: 'jsonb', isNullable: true },
          { name: 'credit_assessment', type: 'jsonb', isNullable: true },
          { name: 'risk_rating', type: 'jsonb', isNullable: true },
          { name: 'insurance_details', type: 'jsonb', isNullable: true },
          { name: 'terms_and_conditions', type: 'text', isNullable: true },
          { name: 'rejection_reason', type: 'text', isNullable: true },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'approved_at', type: 'timestamptz', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'is_recurring', type: 'boolean', default: false },
          { name: 'recurring_config', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('trade_finance_arrangements', new TableIndex({ name: 'IDX_tfa_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('trade_finance_arrangements', new TableIndex({ name: 'IDX_tfa_org_product', columnNames: ['organization_id', 'product_type'] }));
    await queryRunner.createIndex('trade_finance_arrangements', new TableIndex({ name: 'IDX_tfa_po', columnNames: ['purchase_order_id'] }));
    await queryRunner.createIndex('trade_finance_arrangements', new TableIndex({ name: 'IDX_tfa_invoice', columnNames: ['invoice_id'] }));
    await queryRunner.createIndex('trade_finance_arrangements', new TableIndex({ name: 'IDX_tfa_supplier', columnNames: ['supplier_id'] }));
    await queryRunner.createIndex('trade_finance_arrangements', new TableIndex({ name: 'IDX_tfa_financier', columnNames: ['financier_id'] }));
    await queryRunner.createForeignKey('trade_finance_arrangements', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('trade_finance_arrangements', new TableForeignKey({
      columnNames: ['purchase_order_id'], referencedTableName: 'purchase_orders', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('trade_finance_arrangements', new TableForeignKey({
      columnNames: ['invoice_id'], referencedTableName: 'tax_invoices', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('trade_finance_arrangements', new TableForeignKey({
      columnNames: ['supplier_id'], referencedTableName: 'supplier_profiles', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('trade_finance_arrangements', new TableForeignKey({
      columnNames: ['financier_id'], referencedTableName: 'trade_finance_financiers', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'trade_finance_transactions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'arrangement_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: [
            'funding', 'repayment', 'interest_payment', 'fee_payment', 'drawdown',
            'prepayment', 'restructuring', 'write_off', 'insurance_claim', 'adjustment'
          ], isNullable: false },
          { name: 'amount', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'currency', type: 'varchar', length: '3', default: "'INR'" },
          { name: 'exchange_rate', type: 'decimal', precision: 10, scale: 6, default: 1 },
          { name: 'amount_base_currency', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'status', type: 'enum', enum: ['pending', 'processing', 'completed', 'failed', 'reversed'], default: "'pending'" },
          { name: 'reference_number', type: 'varchar', length: '100', isNullable: true },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'payment_details', type: 'jsonb', isNullable: true },
          { name: 'processed_at', type: 'timestamptz', isNullable: true },
          { name: 'processed_by', type: 'uuid', isNullable: true },
          { name: 'failure_reason', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('trade_finance_transactions', new TableIndex({ name: 'IDX_tft_arrangement_created', columnNames: ['arrangement_id', 'created_at'] }));
    await queryRunner.createIndex('trade_finance_transactions', new TableIndex({ name: 'IDX_tft_org_type', columnNames: ['organization_id', 'type'] }));
    await queryRunner.createForeignKey('trade_finance_transactions', new TableForeignKey({
      columnNames: ['arrangement_id'], referencedTableName: 'trade_finance_arrangements', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('trade_finance_transactions', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'trade_finance_documents',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'arrangement_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'document_type', type: 'enum', enum: [
            'application_form', 'financial_statements', 'purchase_order', 'invoice',
            'delivery_proof', 'insurance_policy', 'credit_report', 'legal_opinion',
            'board_resolution', 'kyc_documents', 'collateral_documents', 'contract', 'amendment', 'other'
          ], isNullable: false },
          { name: 'file_name', type: 'varchar', length: '500', isNullable: false },
          { name: 'file_path', type: 'text', isNullable: false },
          { name: 'file_size', type: 'bigint', isNullable: false },
          { name: 'mime_type', type: 'varchar', length: '100', isNullable: true },
          { name: 'checksum', type: 'varchar', length: '64', isNullable: true },
          { name: 'verification_status', type: 'enum', enum: ['pending', 'verified', 'rejected', 'expired'], default: "'pending'" },
          { name: 'verified_at', type: 'timestamptz', isNullable: true },
          { name: 'verified_by', type: 'uuid', isNullable: true },
          { name: 'verification_notes', type: 'text', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('trade_finance_documents', new TableIndex({ name: 'IDX_tfd_arrangement', columnNames: ['arrangement_id'] }));
    await queryRunner.createIndex('trade_finance_documents', new TableIndex({ name: 'IDX_tfd_org_type', columnNames: ['organization_id', 'document_type'] }));
    await queryRunner.createForeignKey('trade_finance_documents', new TableForeignKey({
      columnNames: ['arrangement_id'], referencedTableName: 'trade_finance_arrangements', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('trade_finance_documents', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'trade_finance_financiers',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'product_types', type: 'jsonb', isNullable: false },
          { name: 'min_interest_rate', type: 'decimal', precision: 5, scale: 4, isNullable: true },
          { name: 'max_interest_rate', type: 'decimal', precision: 5, scale: 4, isNullable: true },
          { name: 'min_facility_size', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'max_facility_size', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'min_tenor_days', type: 'int', isNullable: true },
          { name: 'max_tenor_days', type: 'int', isNullable: true },
          { name: 'supported_currencies', type: 'jsonb', isNullable: true },
          { name: 'supported_countries', type: 'jsonb', isNullable: true },
          { name: 'eligibility_criteria', type: 'jsonb', isNullable: true },
          { name: 'required_documents', type: 'jsonb', isNullable: true },
          { name: 'api_endpoint', type: 'text', isNullable: true },
          { name: 'api_credentials_ref', type: 'text', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'is_preferred', type: 'boolean', default: false },
          { name: 'priority', type: 'int', default: 0 },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('trade_finance_financiers', new TableIndex({ name: 'IDX_tff_org_active', columnNames: ['organization_id', 'is_active'] }));
    await queryRunner.createIndex('trade_finance_financiers', new TableIndex({ name: 'IDX_tff_org_products', columnNames: ['organization_id', 'product_types'] }));
    await queryRunner.createForeignKey('trade_finance_financiers', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'trade_finance_credit_limits',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'financier_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: true },
          { name: 'limit_amount', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'utilized_amount', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'available_amount', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'effective_from', type: 'date', isNullable: false },
          { name: 'effective_to', type: 'date', isNullable: true },
          { name: 'conditions', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'enum', enum: ['active', 'suspended', 'expired', 'revoked'], default: "'active'" },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'approved_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('trade_finance_credit_limits', new TableIndex({ name: 'IDX_tfcl_org_supplier', columnNames: ['organization_id', 'supplier_id'] }));
    await queryRunner.createIndex('trade_finance_credit_limits', new TableIndex({ name: 'IDX_tfcl_org_financier', columnNames: ['organization_id', 'financier_id'] }));
    await queryRunner.createIndex('trade_finance_credit_limits', new TableIndex({ name: 'IDX_tfcl_financier_supplier', columnNames: ['financier_id', 'supplier_id'] }));
    await queryRunner.createForeignKey('trade_finance_credit_limits', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('trade_finance_credit_limits', new TableForeignKey({
      columnNames: ['financier_id'], referencedTableName: 'trade_finance_financiers', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('trade_finance_credit_limits', new TableForeignKey({
      columnNames: ['supplier_id'], referencedTableName: 'supplier_profiles', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    // ==================== INTEGRATION HUB TABLES ====================

    await queryRunner.createTable(
      new Table({
        name: 'integrations',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: [
            'erp', 'ecommerce', 'marketplace', 'logistics', 'payment', 'tax',
            'banking', 'crm', 'warehouse', 'edi', 'custom'
          ], isNullable: false },
          { name: 'provider', type: 'enum', enum: [
            'sap', 'oracle', 'netsuite', 'microsoft_dynamics', 'sage', 'quickbooks', 'xero',
            'shopify', 'magento', 'woocommerce', 'amazon', 'flipkart',
            'shiprocket', 'delhivery', 'bluedart', 'fedex', 'dhl',
            'razorpay', 'stripe', 'paytm', 'phonepe',
            'icici', 'hdfc', 'axis', 'kotak', 'yes_bank',
            'cleartax', 'gstn', 'avalara',
            'salesforce', 'hubspot', 'zoho', 'pipedrive',
            'cin7', 'dear', 'tradegecko',
            'custom'
          ], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'enum', enum: [
            'draft', 'pending_config', 'configured', 'testing', 'active', 'paused', 'error', 'deprecated', 'archived'
          ], default: "'draft'" },
          { name: 'config', type: 'jsonb', isNullable: true },
          { name: 'credentials', type: 'jsonb', isNullable: true },
          { name: 'field_mappings', type: 'jsonb', isNullable: true },
          { name: 'transform_rules', type: 'jsonb', isNullable: true },
          { name: 'filters', type: 'jsonb', isNullable: true },
          { name: 'schedule_config', type: 'jsonb', isNullable: true },
          { name: 'webhook_config', type: 'jsonb', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'is_system', type: 'boolean', default: false },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'updated_by', type: 'uuid', isNullable: true },
          { name: 'last_sync_at', type: 'timestamptz', isNullable: true },
          { name: 'last_successful_sync_at', type: 'timestamptz', isNullable: true },
          { name: 'consecutive_failures', type: 'int', default: 0 },
          { name: 'last_error', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('integrations', new TableIndex({ name: 'IDX_integrations_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('integrations', new TableIndex({ name: 'IDX_integrations_org_type', columnNames: ['organization_id', 'type'] }));
    await queryRunner.createIndex('integrations', new TableIndex({ name: 'IDX_integrations_org_provider', columnNames: ['organization_id', 'provider'] }));
    await queryRunner.createForeignKey('integrations', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'integration_syncs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'integration_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'entity_type', type: 'enum', enum: [
            'product', 'category', 'customer', 'supplier', 'purchase_order', 'sales_order',
            'invoice', 'payment', 'inventory', 'shipment', 'warehouse', 'price_list',
            'tax_rate', 'account', 'contact', 'lead', 'opportunity', 'custom'
          ], isNullable: false },
          { name: 'direction', type: 'enum', enum: ['inbound', 'outbound', 'bidirectional'], isNullable: false },
          { name: 'status', type: 'enum', enum: ['pending', 'running', 'completed', 'failed', 'partial', 'cancelled'], default: "'pending'" },
          { name: 'total_records', type: 'int', default: 0 },
          { name: 'processed_records', type: 'int', default: 0 },
          { name: 'successful_records', type: 'int', default: 0 },
          { name: 'failed_records', type: 'int', default: 0 },
          { name: 'skipped_records', type: 'int', default: 0 },
          { name: 'filter_criteria', type: 'jsonb', isNullable: true },
          { name: 'sync_options', type: 'jsonb', isNullable: true },
          { name: 'started_at', type: 'timestamptz', isNullable: true },
          { name: 'completed_at', type: 'timestamptz', isNullable: true },
          { name: 'duration_seconds', type: 'int', isNullable: true },
          { name: 'error_summary', type: 'text', isNullable: true },
          { name: 'error_details', type: 'jsonb', isNullable: true },
          { name: 'triggered_by', type: 'uuid', isNullable: true },
          { name: 'is_manual', type: 'boolean', default: false },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('integration_syncs', new TableIndex({ name: 'IDX_is_integration_status', columnNames: ['integration_id', 'status'] }));
    await queryRunner.createIndex('integration_syncs', new TableIndex({ name: 'IDX_is_integration_entity', columnNames: ['integration_id', 'entity_type'] }));
    await queryRunner.createIndex('integration_syncs', new TableIndex({ name: 'IDX_is_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createForeignKey('integration_syncs', new TableForeignKey({
      columnNames: ['integration_id'], referencedTableName: 'integrations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('integration_syncs', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'integration_mappings',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'integration_id', type: 'uuid', isNullable: false },
          { name: 'entity_type', type: 'enum', enum: [
            'product', 'category', 'customer', 'supplier', 'purchase_order', 'sales_order',
            'invoice', 'payment', 'inventory', 'shipment', 'warehouse', 'price_list',
            'tax_rate', 'account', 'contact', 'lead', 'opportunity', 'custom'
          ], isNullable: false },
          { name: 'external_id', type: 'varchar', length: '500', isNullable: false },
          { name: 'external_reference', type: 'varchar', length: '500', isNullable: true },
          { name: 'internal_id', type: 'uuid', isNullable: true },
          { name: 'field_values', type: 'jsonb', isNullable: true },
          { name: 'sync_metadata', type: 'jsonb', isNullable: true },
          { name: 'last_synced_at', type: 'timestamptz', isNullable: true },
          { name: 'sync_status', type: 'enum', enum: ['synced', 'pending', 'conflict', 'deleted'], default: "'pending'" },
          { name: 'conflict_data', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('integration_mappings', new TableIndex({ name: 'IDX_im_integration_entity', columnNames: ['integration_id', 'entity_type'] }));
    await queryRunner.createIndex('integration_mappings', new TableIndex({ name: 'IDX_im_integration_external', columnNames: ['integration_id', 'external_id'] }));
    await queryRunner.createIndex('integration_mappings', new TableIndex({ name: 'IDX_im_integration_internal', columnNames: ['integration_id', 'internal_id'] }));
    await queryRunner.createForeignKey('integration_mappings', new TableForeignKey({
      columnNames: ['integration_id'], referencedTableName: 'integrations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'integration_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'integration_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'level', type: 'enum', enum: ['debug', 'info', 'warn', 'error', 'critical'], isNullable: false },
          { name: 'message', type: 'varchar', length: '500', isNullable: false },
          { name: 'details', type: 'text', isNullable: true },
          { name: 'context', type: 'jsonb', isNullable: true },
          { name: 'sync_id', type: 'uuid', isNullable: true },
          { name: 'entity_type', type: 'varchar', length: '100', isNullable: true },
          { name: 'entity_id', type: 'varchar', length: '500', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('integration_logs', new TableIndex({ name: 'IDX_il_integration_level', columnNames: ['integration_id', 'level'] }));
    await queryRunner.createIndex('integration_logs', new TableIndex({ name: 'IDX_il_integration_created', columnNames: ['integration_id', 'created_at'] }));
    await queryRunner.createIndex('integration_logs', new TableIndex({ name: 'IDX_il_org_level', columnNames: ['organization_id', 'level'] }));
    await queryRunner.createForeignKey('integration_logs', new TableForeignKey({
      columnNames: ['integration_id'], referencedTableName: 'integrations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('integration_logs', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('integration_logs', new TableForeignKey({
      columnNames: ['sync_id'], referencedTableName: 'integration_syncs', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'integration_templates',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'type', type: 'enum', enum: [
            'erp', 'ecommerce', 'marketplace', 'logistics', 'payment', 'tax',
            'banking', 'crm', 'warehouse', 'edi', 'custom'
          ], isNullable: false },
          { name: 'provider', type: 'enum', enum: [
            'sap', 'oracle', 'netsuite', 'microsoft_dynamics', 'sage', 'quickbooks', 'xero',
            'shopify', 'magento', 'woocommerce', 'amazon', 'flipkart',
            'shiprocket', 'delhivery', 'bluedart', 'fedex', 'dhl',
            'razorpay', 'stripe', 'paytm', 'phonepe',
            'icici', 'hdfc', 'axis', 'kotak', 'yes_bank',
            'cleartax', 'gstn', 'avalara',
            'salesforce', 'hubspot', 'zoho', 'pipedrive',
            'cin7', 'dear', 'tradegecko',
            'custom'
          ], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'default_config', type: 'jsonb', isNullable: false },
          { name: 'required_credentials', type: 'jsonb', isNullable: false },
          { name: 'default_field_mappings', type: 'jsonb', isNullable: false },
          { name: 'default_transform_rules', type: 'jsonb', isNullable: true },
          { name: 'supported_entities', type: 'jsonb', isNullable: true },
          { name: 'supported_operations', type: 'jsonb', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'is_public', type: 'boolean', default: false },
          { name: 'version', type: 'int', default: 1 },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('integration_templates', new TableIndex({ name: 'IDX_it_type_provider', columnNames: ['type', 'provider'] }));
    await queryRunner.createIndex('integration_templates', new TableIndex({ name: 'IDX_it_public_active', columnNames: ['is_public', 'is_active'] }));

    await queryRunner.createTable(
      new Table({
        name: 'integration_webhooks',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'integration_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'event_type', type: 'varchar', length: '200', isNullable: false },
          { name: 'target_url', type: 'text', isNullable: false },
          { name: 'headers', type: 'jsonb', isNullable: true },
          { name: 'secret', type: 'jsonb', isNullable: true },
          { name: 'filter', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'enum', enum: ['active', 'inactive', 'failed'], default: "'active'" },
          { name: 'consecutive_failures', type: 'int', default: 0 },
          { name: 'last_triggered_at', type: 'timestamptz', isNullable: true },
          { name: 'last_error', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('integration_webhooks', new TableIndex({ name: 'IDX_iw_integration_event', columnNames: ['integration_id', 'event_type'] }));
    await queryRunner.createIndex('integration_webhooks', new TableIndex({ name: 'IDX_iw_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createForeignKey('integration_webhooks', new TableForeignKey({
      columnNames: ['integration_id'], referencedTableName: 'integrations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('integration_webhooks', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    // ==================== MARKETPLACE ADVANCED TABLES ====================

    await queryRunner.createTable(
      new Table({
        name: 'auctions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: true },
          { name: 'type', type: 'enum', enum: ['english', 'dutch', 'sealed_bid', 'vickrey', 'reverse', 'penny'], isNullable: false },
          { name: 'title', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'enum', enum: ['draft', 'scheduled', 'live', 'paused', 'ended', 'cancelled', 'settled', 'disputed'], default: "'draft'" },
          { name: 'starting_price', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'reserve_price', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'buy_now_price', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'current_price', type: 'decimal', precision: 15, scale: 2, default: 0 },
          { name: 'min_increment', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'quantity', type: 'int', default: 1 },
          { name: 'lot_size', type: 'int', default: 1 },
          { name: 'start_time', type: 'timestamptz', isNullable: false },
          { name: 'end_time', type: 'timestamptz', isNullable: false },
          { name: 'extension_minutes', type: 'int', isNullable: true },
          { name: 'extension_count', type: 'int', default: 0 },
          { name: 'max_extensions', type: 'int', default: 3 },
          { name: 'bidder_requirements', type: 'jsonb', isNullable: true },
          { name: 'terms_and_conditions', type: 'jsonb', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'published_at', type: 'timestamptz', isNullable: true },
          { name: 'ended_at', type: 'timestamptz', isNullable: true },
          { name: 'winner_id', type: 'uuid', isNullable: true },
          { name: 'winning_price', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('auctions', new TableIndex({ name: 'IDX_auctions_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('auctions', new TableIndex({ name: 'IDX_auctions_org_product', columnNames: ['organization_id', 'product_id'] }));
    await queryRunner.createIndex('auctions', new TableIndex({ name: 'IDX_auctions_org_supplier', columnNames: ['organization_id', 'supplier_id'] }));
    await queryRunner.createIndex('auctions', new TableIndex({ name: 'IDX_auctions_status_time', columnNames: ['status', 'start_time', 'end_time'] }));
    await queryRunner.createForeignKey('auctions', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('auctions', new TableForeignKey({
      columnNames: ['product_id'], referencedTableName: 'products', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('auctions', new TableForeignKey({
      columnNames: ['supplier_id'], referencedTableName: 'supplier_profiles', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'auction_bids',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'auction_id', type: 'uuid', isNullable: false },
          { name: 'bidder_id', type: 'uuid', isNullable: false },
          { name: 'amount', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'quantity', type: 'int', default: 1 },
          { name: 'status', type: 'enum', enum: ['active', 'outbid', 'won', 'lost', 'withdrawn', 'invalid'], default: "'active'" },
          { name: 'is_proxy', type: 'boolean', default: false },
          { name: 'proxy_max_amount', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('auction_bids', new TableIndex({ name: 'IDX_ab_auction_status', columnNames: ['auction_id', 'status'] }));
    await queryRunner.createIndex('auction_bids', new TableIndex({ name: 'IDX_ab_auction_amount', columnNames: ['auction_id', 'amount'] }));
    await queryRunner.createIndex('auction_bids', new TableIndex({ name: 'IDX_ab_bidder_created', columnNames: ['bidder_id', 'created_at'] }));
    await queryRunner.createForeignKey('auction_bids', new TableForeignKey({
      columnNames: ['auction_id'], referencedTableName: 'auctions', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'group_buys',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: true },
          { name: 'status', type: 'enum', enum: ['forming', 'active', 'success', 'failed', 'cancelled', 'settled'], default: "'forming'" },
          { name: 'title', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'target_price', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'list_price', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'min_quantity', type: 'int', isNullable: false },
          { name: 'max_quantity', type: 'int', isNullable: true },
          { name: 'current_quantity', type: 'int', default: 0 },
          { name: 'participant_count', type: 'int', default: 0 },
          { name: 'start_time', type: 'timestamptz', isNullable: false },
          { name: 'end_time', type: 'timestamptz', isNullable: false },
          { name: 'tiered_pricing', type: 'jsonb', isNullable: true },
          { name: 'participant_rewards', type: 'jsonb', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'settled_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('group_buys', new TableIndex({ name: 'IDX_gb_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('group_buys', new TableIndex({ name: 'IDX_gb_org_product', columnNames: ['organization_id', 'product_id'] }));
    await queryRunner.createIndex('group_buys', new TableIndex({ name: 'IDX_gb_status_time', columnNames: ['status', 'end_time'] }));
    await queryRunner.createForeignKey('group_buys', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('group_buys', new TableForeignKey({
      columnNames: ['product_id'], referencedTableName: 'products', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('group_buys', new TableForeignKey({
      columnNames: ['supplier_id'], referencedTableName: 'supplier_profiles', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'group_buy_participants',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'group_buy_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: false },
          { name: 'quantity', type: 'int', default: 1 },
          { name: 'committed_price', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'status', type: 'enum', enum: ['committed', 'confirmed', 'cancelled', 'fulfilled'], default: "'committed'" },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('group_buy_participants', new TableIndex({ name: 'IDX_gbp_gb_status', columnNames: ['group_buy_id', 'status'] }));
    await queryRunner.createIndex('group_buy_participants', new TableIndex({ name: 'IDX_gbp_user_created', columnNames: ['user_id', 'created_at'] }));
    await queryRunner.createForeignKey('group_buy_participants', new TableForeignKey({
      columnNames: ['group_buy_id'], referencedTableName: 'group_buys', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'dynamic_pricing_rules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: ['volume_discount', 'time_based', 'demand_based', 'competitor_based', 'inventory_based', 'loyalty_based', 'custom'], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'product_id', type: 'uuid', isNullable: true },
          { name: 'category_id', type: 'uuid', isNullable: true },
          { name: 'supplier_id', type: 'uuid', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'priority', type: 'int', default: 0 },
          { name: 'conditions', type: 'jsonb', isNullable: false },
          { name: 'actions', type: 'jsonb', isNullable: false },
          { name: 'valid_from', type: 'timestamptz', isNullable: true },
          { name: 'valid_to', type: 'timestamptz', isNullable: true },
          { name: 'schedule', type: 'jsonb', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('dynamic_pricing_rules', new TableIndex({ name: 'IDX_dpr_org_active', columnNames: ['organization_id', 'is_active'] }));
    await queryRunner.createIndex('dynamic_pricing_rules', new TableIndex({ name: 'IDX_dpr_org_product', columnNames: ['organization_id', 'product_id'] }));
    await queryRunner.createIndex('dynamic_pricing_rules', new TableIndex({ name: 'IDX_dpr_org_category', columnNames: ['organization_id', 'category_id'] }));
    await queryRunner.createIndex('dynamic_pricing_rules', new TableIndex({ name: 'IDX_dpr_org_supplier', columnNames: ['organization_id', 'supplier_id'] }));
    await queryRunner.createForeignKey('dynamic_pricing_rules', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('dynamic_pricing_rules', new TableForeignKey({
      columnNames: ['product_id'], referencedTableName: 'products', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('dynamic_pricing_rules', new TableForeignKey({
      columnNames: ['supplier_id'], referencedTableName: 'supplier_profiles', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'price_quotes',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: true },
          { name: 'buyer_id', type: 'uuid', isNullable: false },
          { name: 'unit_price', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'quantity', type: 'int', isNullable: false },
          { name: 'total_price', type: 'decimal', precision: 15, scale: 2, isNullable: false },
          { name: 'discount_percentage', type: 'decimal', precision: 5, scale: 2, isNullable: true },
          { name: 'status', type: 'enum', enum: ['pending', 'accepted', 'rejected', 'expired', 'countered'], default: "'pending'" },
          { name: 'valid_until', type: 'timestamptz', isNullable: true },
          { name: 'responded_at', type: 'timestamptz', isNullable: true },
          { name: 'responded_by', type: 'uuid', isNullable: true },
          { name: 'notes', type: 'text', isNullable: true },
          { name: 'applied_rules', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('price_quotes', new TableIndex({ name: 'IDX_pq_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('price_quotes', new TableIndex({ name: 'IDX_pq_org_product', columnNames: ['organization_id', 'product_id'] }));
    await queryRunner.createIndex('price_quotes', new TableIndex({ name: 'IDX_pq_org_supplier', columnNames: ['organization_id', 'supplier_id'] }));
    await queryRunner.createIndex('price_quotes', new TableIndex({ name: 'IDX_pq_buyer_created', columnNames: ['buyer_id', 'created_at'] }));
    await queryRunner.createForeignKey('price_quotes', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('price_quotes', new TableForeignKey({
      columnNames: ['product_id'], referencedTableName: 'products', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('price_quotes', new TableForeignKey({
      columnNames: ['supplier_id'], referencedTableName: 'supplier_profiles', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('price_quotes', new TableForeignKey({
      columnNames: ['buyer_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'marketplace_promotions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: [
            'percentage_discount', 'fixed_discount', 'buy_x_get_y', 'free_shipping',
            'bundle_discount', 'loyalty_bonus', 'first_order_discount', 'volume_discount',
            'flash_sale', 'clearance'
          ], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'enum', enum: ['draft', 'scheduled', 'active', 'paused', 'ended', 'cancelled'], default: "'draft'" },
          { name: 'discount_config', type: 'jsonb', isNullable: false },
          { name: 'applicable_products', type: 'jsonb', isNullable: true },
          { name: 'applicable_categories', type: 'jsonb', isNullable: true },
          { name: 'applicable_suppliers', type: 'jsonb', isNullable: true },
          { name: 'target_buyers', type: 'jsonb', isNullable: true },
          { name: 'conditions', type: 'jsonb', isNullable: true },
          { name: 'start_date', type: 'date', isNullable: false },
          { name: 'end_date', type: 'date', isNullable: false },
          { name: 'max_uses', type: 'int', isNullable: true },
          { name: 'current_uses', type: 'int', default: 0 },
          { name: 'max_uses_per_buyer', type: 'int', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('marketplace_promotions', new TableIndex({ name: 'IDX_mp_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('marketplace_promotions', new TableIndex({ name: 'IDX_mp_org_type', columnNames: ['organization_id', 'type'] }));
    await queryRunner.createIndex('marketplace_promotions', new TableIndex({ name: 'IDX_mp_status_dates', columnNames: ['status', 'start_date', 'end_date'] }));
    await queryRunner.createForeignKey('marketplace_promotions', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    // ==================== DEVELOPER PLATFORM TABLES ====================

    await queryRunner.createTable(
      new Table({
        name: 'api_products',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'version', type: 'varchar', length: '100', isNullable: false },
          { name: 'status', type: 'enum', enum: ['draft', 'published', 'deprecated', 'retired'], default: "'draft'" },
          { name: 'visibility', type: 'enum', enum: ['private', 'public', 'partner'], default: "'private'" },
          { name: 'apis', type: 'jsonb', isNullable: false },
          { name: 'authentication', type: 'jsonb', isNullable: true },
          { name: 'rate_limits', type: 'jsonb', isNullable: true },
          { name: 'quotas', type: 'jsonb', isNullable: true },
          { name: 'terms_of_service', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'published_at', type: 'timestamptz', isNullable: true },
          { name: 'deprecated_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('api_products', new TableIndex({ name: 'IDX_ap_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('api_products', new TableIndex({ name: 'IDX_ap_org_visibility', columnNames: ['organization_id', 'visibility'] }));
    await queryRunner.createForeignKey('api_products', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'api_subscriptions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'api_product_id', type: 'uuid', isNullable: false },
          { name: 'subscriber_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'enum', enum: ['pending', 'active', 'suspended', 'cancelled', 'expired'], default: "'pending'" },
          { name: 'approved_scopes', type: 'jsonb', isNullable: true },
          { name: 'custom_quotas', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'approved_at', type: 'timestamptz', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'cancelled_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('api_subscriptions', new TableIndex({ name: 'IDX_as_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('api_subscriptions', new TableIndex({ name: 'IDX_as_product_status', columnNames: ['api_product_id', 'status'] }));
    await queryRunner.createIndex('api_subscriptions', new TableIndex({ name: 'IDX_as_subscriber_status', columnNames: ['subscriber_id', 'status'] }));
    await queryRunner.createForeignKey('api_subscriptions', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('api_subscriptions', new TableForeignKey({
      columnNames: ['api_product_id'], referencedTableName: 'api_products', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('api_subscriptions', new TableForeignKey({
      columnNames: ['subscriber_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'api_keys',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'subscription_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '100', isNullable: false },
          { name: 'key_prefix', type: 'varchar', length: '100', isNullable: false },
          { name: 'key_hash', type: 'varchar', length: '128', isNullable: false },
          { name: 'status', type: 'enum', enum: ['active', 'revoked', 'expired'], default: "'active'" },
          { name: 'scopes', type: 'jsonb', isNullable: true },
          { name: 'rate_limits', type: 'jsonb', isNullable: true },
          { name: 'last_used_at', type: 'timestamptz', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'revoked_at', type: 'timestamptz', isNullable: true },
          { name: 'revoked_by', type: 'uuid', isNullable: true },
          { name: 'revocation_reason', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('api_keys', new TableIndex({ name: 'IDX_ak_subscription_status', columnNames: ['subscription_id', 'status'] }));
    await queryRunner.createIndex('api_keys', new TableIndex({ name: 'IDX_ak_key_hash_status', columnNames: ['key_hash', 'status'] }));
    await queryRunner.createIndex('api_keys', new TableIndex({ name: 'IDX_ak_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createForeignKey('api_keys', new TableForeignKey({
      columnNames: ['subscription_id'], referencedTableName: 'api_subscriptions', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('api_keys', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'api_usage_logs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'api_key_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'api_product_id', type: 'uuid', isNullable: true },
          { name: 'endpoint', type: 'varchar', length: '500', isNullable: false },
          { name: 'method', type: 'varchar', length: '10', isNullable: false },
          { name: 'status_code', type: 'int', isNullable: false },
          { name: 'response_time_ms', type: 'bigint', isNullable: false },
          { name: 'request_size_bytes', type: 'bigint', isNullable: true },
          { name: 'response_size_bytes', type: 'bigint', isNullable: true },
          { name: 'client_ip', type: 'varchar', length: '45', isNullable: true },
          { name: 'user_agent', type: 'text', isNullable: true },
          { name: 'request_headers', type: 'jsonb', isNullable: true },
          { name: 'response_headers', type: 'jsonb', isNullable: true },
          { name: 'is_error', type: 'boolean', default: false },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('api_usage_logs', new TableIndex({ name: 'IDX_aul_key_created', columnNames: ['api_key_id', 'created_at'] }));
    await queryRunner.createIndex('api_usage_logs', new TableIndex({ name: 'IDX_aul_org_product_created', columnNames: ['organization_id', 'api_product_id', 'created_at'] }));
    await queryRunner.createIndex('api_usage_logs', new TableIndex({ name: 'IDX_aul_endpoint_method_created', columnNames: ['endpoint', 'method', 'created_at'] }));
    await queryRunner.createForeignKey('api_usage_logs', new TableForeignKey({
      columnNames: ['api_key_id'], referencedTableName: 'api_keys', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('api_usage_logs', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('api_usage_logs', new TableForeignKey({
      columnNames: ['api_product_id'], referencedTableName: 'api_products', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'api_documentation',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'api_product_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: ['openapi', 'postman', 'markdown', 'html', 'tutorial', 'guide', 'reference'], isNullable: false },
          { name: 'title', type: 'varchar', length: '500', isNullable: false },
          { name: 'content', type: 'text', isNullable: true },
          { name: 'file_path', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'version', type: 'int', default: 0 },
          { name: 'is_published', type: 'boolean', default: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('api_documentation', new TableIndex({ name: 'IDX_ad_product_type', columnNames: ['api_product_id', 'type'] }));
    await queryRunner.createForeignKey('api_documentation', new TableForeignKey({
      columnNames: ['api_product_id'], referencedTableName: 'api_products', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'developer_applications',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'owner_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'website', type: 'text', isNullable: true },
          { name: 'logo_url', type: 'text', isNullable: true },
          { name: 'redirect_uris', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'enum', enum: ['pending', 'approved', 'rejected', 'suspended'], default: "'pending'" },
          { name: 'scopes', type: 'jsonb', isNullable: true },
          { name: 'reviewed_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamptz', isNullable: true },
          { name: 'rejection_reason', type: 'text', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('developer_applications', new TableIndex({ name: 'IDX_da_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('developer_applications', new TableIndex({ name: 'IDX_da_owner_status', columnNames: ['owner_id', 'status'] }));
    await queryRunner.createForeignKey('developer_applications', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'developer_application_credentials',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'application_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: ['oauth2_client', 'api_key', 'jwt', 'saml'], isNullable: false },
          { name: 'client_id', type: 'varchar', length: '100', isNullable: true },
          { name: 'client_secret_hash', type: 'varchar', length: '256', isNullable: true },
          { name: 'config', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('developer_application_credentials', new TableIndex({ name: 'IDX_dac_application_type', columnNames: ['application_id', 'type'] }));
    await queryRunner.createForeignKey('developer_application_credentials', new TableForeignKey({
      columnNames: ['application_id'], referencedTableName: 'developer_applications', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'sandbox_environments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'owner_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'enum', enum: ['provisioning', 'ready', 'error', 'terminated'], default: "'provisioning'" },
          { name: 'config', type: 'jsonb', isNullable: true },
          { name: 'endpoints', type: 'jsonb', isNullable: true },
          { name: 'test_data', type: 'jsonb', isNullable: true },
          { name: 'expires_at', type: 'timestamptz', isNullable: true },
          { name: 'last_accessed_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('sandbox_environments', new TableIndex({ name: 'IDX_se_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('sandbox_environments', new TableIndex({ name: 'IDX_se_owner_status', columnNames: ['owner_id', 'status'] }));
    await queryRunner.createForeignKey('sandbox_environments', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'webhook_endpoints',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'subscriber_id', type: 'uuid', isNullable: true },
          { name: 'url', type: 'varchar', length: '500', isNullable: false },
          { name: 'events', type: 'jsonb', isNullable: false },
          { name: 'headers', type: 'jsonb', isNullable: true },
          { name: 'secret', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'enum', enum: ['active', 'inactive', 'failed'], default: "'active'" },
          { name: 'consecutive_failures', type: 'int', default: 0 },
          { name: 'last_triggered_at', type: 'timestamptz', isNullable: true },
          { name: 'last_error', type: 'text', isNullable: true },
          { name: 'filter', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('webhook_endpoints', new TableIndex({ name: 'IDX_we_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('webhook_endpoints', new TableIndex({ name: 'IDX_we_subscriber_status', columnNames: ['subscriber_id', 'status'] }));
    await queryRunner.createForeignKey('webhook_endpoints', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('webhook_endpoints', new TableForeignKey({
      columnNames: ['subscriber_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'webhook_deliveries',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'endpoint_id', type: 'uuid', isNullable: false },
          { name: 'event_type', type: 'varchar', length: '200', isNullable: false },
          { name: 'payload', type: 'jsonb', isNullable: false },
          { name: 'status', type: 'enum', enum: ['pending', 'delivered', 'failed', 'retrying'], default: "'pending'" },
          { name: 'http_status', type: 'int', isNullable: true },
          { name: 'response_body', type: 'text', isNullable: true },
          { name: 'attempt', type: 'int', default: 0 },
          { name: 'delivered_at', type: 'timestamptz', isNullable: true },
          { name: 'next_retry_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('webhook_deliveries', new TableIndex({ name: 'IDX_wd_endpoint_status', columnNames: ['endpoint_id', 'status'] }));
    await queryRunner.createIndex('webhook_deliveries', new TableIndex({ name: 'IDX_wd_endpoint_event_created', columnNames: ['endpoint_id', 'event_type', 'created_at'] }));
    await queryRunner.createForeignKey('webhook_deliveries', new TableForeignKey({
      columnNames: ['endpoint_id'], referencedTableName: 'webhook_endpoints', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'api_analytics',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'api_product_id', type: 'uuid', isNullable: true },
          { name: 'date', type: 'date', isNullable: false },
          { name: 'total_requests', type: 'bigint', default: 0 },
          { name: 'successful_requests', type: 'bigint', default: 0 },
          { name: 'failed_requests', type: 'bigint', default: 0 },
          { name: 'avg_response_time_ms', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'p50_response_time_ms', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'p95_response_time_ms', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'p99_response_time_ms', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'total_bandwidth_bytes', type: 'bigint', default: 0 },
          { name: 'by_endpoint', type: 'jsonb', isNullable: true },
          { name: 'by_status_code', type: 'jsonb', isNullable: true },
          { name: 'by_consumer', type: 'jsonb', isNullable: true },
          { name: 'error_breakdown', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('api_analytics', new TableIndex({ name: 'IDX_aa_org_date', columnNames: ['organization_id', 'date'], isUnique: true }));
    await queryRunner.createIndex('api_analytics', new TableIndex({ name: 'IDX_aa_product_date', columnNames: ['api_product_id', 'date'] }));
    await queryRunner.createForeignKey('api_analytics', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('api_analytics', new TableForeignKey({
      columnNames: ['api_product_id'], referencedTableName: 'api_products', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    // ==================== MOBILE API TABLES ====================

    await queryRunner.createTable(
      new Table({
        name: 'mobile_devices',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: false },
          { name: 'platform', type: 'enum', enum: ['ios', 'android', 'web', 'harmony'], isNullable: false },
          { name: 'push_token', type: 'varchar', length: '500', isNullable: false },
          { name: 'device_id', type: 'varchar', length: '200', isNullable: true },
          { name: 'device_model', type: 'varchar', length: '200', isNullable: true },
          { name: 'os_version', type: 'varchar', length: '100', isNullable: true },
          { name: 'app_version', type: 'varchar', length: '100', isNullable: true },
          { name: 'build_number', type: 'varchar', length: '100', isNullable: true },
          { name: 'status', type: 'enum', enum: ['active', 'inactive', 'blocked', 'unregistered'], default: "'active'" },
          { name: 'capabilities', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'last_active_at', type: 'timestamptz', isNullable: true },
          { name: 'registered_at', type: 'timestamptz', isNullable: true },
          { name: 'unregistered_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('mobile_devices', new TableIndex({ name: 'IDX_md_org_user', columnNames: ['organization_id', 'user_id'] }));
    await queryRunner.createIndex('mobile_devices', new TableIndex({ name: 'IDX_md_org_platform', columnNames: ['organization_id', 'platform'] }));
    await queryRunner.createIndex('mobile_devices', new TableIndex({ name: 'IDX_md_push_token_platform', columnNames: ['push_token', 'platform'] }));
    await queryRunner.createIndex('mobile_devices', new TableIndex({ name: 'IDX_md_status_last_active', columnNames: ['status', 'last_active_at'] }));
    await queryRunner.createForeignKey('mobile_devices', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'push_notifications',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'device_id', type: 'uuid', isNullable: true },
          { name: 'campaign_id', type: 'uuid', isNullable: true },
          { name: 'status', type: 'enum', enum: ['pending', 'sent', 'delivered', 'failed', 'opened', 'dismissed'], default: "'pending'" },
          { name: 'title', type: 'varchar', length: '200', isNullable: false },
          { name: 'body', type: 'text', isNullable: false },
          { name: 'data', type: 'jsonb', isNullable: true },
          { name: 'options', type: 'jsonb', isNullable: true },
          { name: 'apns_config', type: 'jsonb', isNullable: true },
          { name: 'fcm_config', type: 'jsonb', isNullable: true },
          { name: 'scheduled_at', type: 'timestamptz', isNullable: true },
          { name: 'sent_at', type: 'timestamptz', isNullable: true },
          { name: 'delivered_at', type: 'timestamptz', isNullable: true },
          { name: 'opened_at', type: 'timestamptz', isNullable: true },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'retry_count', type: 'int', default: 0 },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('push_notifications', new TableIndex({ name: 'IDX_pn_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('push_notifications', new TableIndex({ name: 'IDX_pn_device_status', columnNames: ['device_id', 'status'] }));
    await queryRunner.createIndex('push_notifications', new TableIndex({ name: 'IDX_pn_campaign_status', columnNames: ['campaign_id', 'status'] }));
    await queryRunner.createIndex('push_notifications', new TableIndex({ name: 'IDX_pn_created', columnNames: ['created_at'] }));
    await queryRunner.createForeignKey('push_notifications', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('push_notifications', new TableForeignKey({
      columnNames: ['device_id'], referencedTableName: 'mobile_devices', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'push_campaigns',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: ['broadcast', 'segmented', 'triggered', 'transactional', 'ab_test'], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'enum', enum: ['draft', 'scheduled', 'running', 'paused', 'completed', 'cancelled'], default: "'draft'" },
          { name: 'title', type: 'varchar', length: '200', isNullable: false },
          { name: 'body', type: 'text', isNullable: false },
          { name: 'data', type: 'jsonb', isNullable: true },
          { name: 'targeting', type: 'jsonb', isNullable: true },
          { name: 'ab_test_config', type: 'jsonb', isNullable: true },
          { name: 'scheduled_at', type: 'timestamptz', isNullable: true },
          { name: 'started_at', type: 'timestamptz', isNullable: true },
          { name: 'completed_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('push_campaigns', new TableIndex({ name: 'IDX_pc_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('push_campaigns', new TableIndex({ name: 'IDX_pc_org_type', columnNames: ['organization_id', 'type'] }));
    await queryRunner.createIndex('push_campaigns', new TableIndex({ name: 'IDX_pc_status_scheduled', columnNames: ['status', 'scheduled_at'] }));
    await queryRunner.createForeignKey('push_campaigns', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'app_versions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'platform', type: 'enum', enum: ['ios', 'android', 'web', 'harmony'], isNullable: false },
          { name: 'version_name', type: 'varchar', length: '50', isNullable: false },
          { name: 'version_code', type: 'int', isNullable: false },
          { name: 'status', type: 'enum', enum: ['draft', 'in_review', 'approved', 'rejected', 'live', 'deprecated'], default: "'draft'" },
          { name: 'release_notes', type: 'text', isNullable: true },
          { name: 'changelog', type: 'text', isNullable: true },
          { name: 'is_mandatory', type: 'boolean', default: false },
          { name: 'is_beta', type: 'boolean', default: false },
          { name: 'minimum_supported_version', type: 'jsonb', isNullable: true },
          { name: 'rollout_percentage', type: 'jsonb', isNullable: true },
          { name: 'rollout_countries', type: 'jsonb', isNullable: true },
          { name: 'download_url', type: 'text', isNullable: true },
          { name: 'package_name', type: 'text', isNullable: true },
          { name: 'signature_hash', type: 'varchar', length: '64', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'released_by', type: 'uuid', isNullable: true },
          { name: 'released_at', type: 'timestamptz', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('app_versions', new TableIndex({ name: 'IDX_av_org_platform_status', columnNames: ['organization_id', 'platform', 'status'] }));
    await queryRunner.createIndex('app_versions', new TableIndex({ name: 'IDX_av_org_platform_code', columnNames: ['organization_id', 'platform', 'version_code'], isUnique: true }));
    await queryRunner.createForeignKey('app_versions', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'mobile_feature_flags',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'variants', type: 'jsonb', isNullable: false },
          { name: 'targeting', type: 'jsonb', isNullable: true },
          { name: 'rollout_percentage', type: 'jsonb', isNullable: true },
          { name: 'default_variant', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('mobile_feature_flags', new TableIndex({ name: 'IDX_mff_org_key', columnNames: ['organization_id', 'key'], isUnique: true }));
    await queryRunner.createIndex('mobile_feature_flags', new TableIndex({ name: 'IDX_mff_org_active', columnNames: ['organization_id', 'is_active'] }));
    await queryRunner.createForeignKey('mobile_feature_flags', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'mobile_analytics_events',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: true },
          { name: 'device_id', type: 'uuid', isNullable: true },
          { name: 'session_id', type: 'varchar', length: '100', isNullable: false },
          { name: 'event_name', type: 'varchar', length: '200', isNullable: false },
          { name: 'event_properties', type: 'jsonb', isNullable: true },
          { name: 'user_properties', type: 'jsonb', isNullable: true },
          { name: 'device_properties', type: 'jsonb', isNullable: true },
          { name: 'app_properties', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('mobile_analytics_events', new TableIndex({ name: 'IDX_mae_org_event_created', columnNames: ['organization_id', 'event_name', 'created_at'] }));
    await queryRunner.createIndex('mobile_analytics_events', new TableIndex({ name: 'IDX_mae_org_user_created', columnNames: ['organization_id', 'user_id', 'created_at'] }));
    await queryRunner.createIndex('mobile_analytics_events', new TableIndex({ name: 'IDX_mae_org_session_created', columnNames: ['organization_id', 'session_id', 'created_at'] }));
    await queryRunner.createForeignKey('mobile_analytics_events', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'mobile_sessions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: true },
          { name: 'device_id', type: 'uuid', isNullable: true },
          { name: 'session_id', type: 'varchar', length: '100', isNullable: false },
          { name: 'started_at', type: 'timestamptz', isNullable: false },
          { name: 'ended_at', type: 'timestamptz', isNullable: true },
          { name: 'duration_seconds', type: 'int', isNullable: true },
          { name: 'screens_visited', type: 'jsonb', isNullable: true },
          { name: 'events_count', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('mobile_sessions', new TableIndex({ name: 'IDX_ms_org_user_started', columnNames: ['organization_id', 'user_id', 'started_at'] }));
    await queryRunner.createIndex('mobile_sessions', new TableIndex({ name: 'IDX_ms_org_device_started', columnNames: ['organization_id', 'device_id', 'started_at'] }));
    await queryRunner.createIndex('mobile_sessions', new TableIndex({ name: 'IDX_ms_session_id', columnNames: ['session_id'], isUnique: true }));
    await queryRunner.createForeignKey('mobile_sessions', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'mobile_crash_reports',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'user_id', type: 'uuid', isNullable: true },
          { name: 'device_id', type: 'uuid', isNullable: true },
          { name: 'app_version', type: 'varchar', length: '100', isNullable: false },
          { name: 'os_version', type: 'varchar', length: '100', isNullable: false },
          { name: 'device_model', type: 'varchar', length: '200', isNullable: false },
          { name: 'crash_type', type: 'text', isNullable: false },
          { name: 'crash_message', type: 'text', isNullable: false },
          { name: 'stack_trace', type: 'text', isNullable: false },
          { name: 'threads', type: 'jsonb', isNullable: true },
          { name: 'binary_images', type: 'jsonb', isNullable: true },
          { name: 'system_info', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'enum', enum: ['new', 'investigating', 'fixed', 'wont_fix', 'duplicate'], default: "'new'" },
          { name: 'occurrences', type: 'int', default: 1 },
          { name: 'first_occurred_at', type: 'timestamptz', isNullable: true },
          { name: 'last_occurred_at', type: 'timestamptz', isNullable: true },
          { name: 'assigned_to', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('mobile_crash_reports', new TableIndex({ name: 'IDX_mcr_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('mobile_crash_reports', new TableIndex({ name: 'IDX_mcr_org_version_created', columnNames: ['organization_id', 'app_version', 'created_at'] }));
    await queryRunner.createIndex('mobile_crash_reports', new TableIndex({ name: 'IDX_mcr_device_created', columnNames: ['device_id', 'created_at'] }));
    await queryRunner.createForeignKey('mobile_crash_reports', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'mobile_ab_tests',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'key', type: 'varchar', length: '100', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'enum', enum: ['draft', 'running', 'paused', 'completed', 'archived'], default: "'draft'" },
          { name: 'variants', type: 'jsonb', isNullable: false },
          { name: 'targeting', type: 'jsonb', isNullable: true },
          { name: 'goals', type: 'jsonb', isNullable: true },
          { name: 'results', type: 'jsonb', isNullable: true },
          { name: 'started_at', type: 'timestamptz', isNullable: true },
          { name: 'ended_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('mobile_ab_tests', new TableIndex({ name: 'IDX_mat_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('mobile_ab_tests', new TableIndex({ name: 'IDX_mat_org_key', columnNames: ['organization_id', 'key'], isUnique: true }));
    await queryRunner.createForeignKey('mobile_ab_tests', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    // ==================== SUSTAINABILITY TABLES ====================

    await queryRunner.createTable(
      new Table({
        name: 'emission_records',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'scope', type: 'enum', enum: ['scope_1', 'scope_2', 'scope_3'], isNullable: false },
          { name: 'category', type: 'enum', enum: [
            'stationary_combustion', 'mobile_combustion', 'fugitive_emissions', 'process_emissions',
            'purchased_electricity', 'purchased_heat', 'purchased_steam', 'purchased_cooling',
            'purchased_goods_services', 'capital_goods', 'fuel_energy_related', 'upstream_transportation',
            'waste_generated', 'business_travel', 'employee_commuting', 'upstream_leased_assets',
            'downstream_transportation', 'processing_sold_products', 'use_sold_products',
            'end_of_life_treatment', 'downstream_leased_assets', 'franchises', 'investments'
          ], isNullable: false },
          { name: 'source_name', type: 'varchar', length: '200', isNullable: false },
          { name: 'source_type', type: 'varchar', length: '100', isNullable: true },
          { name: 'source_id', type: 'uuid', isNullable: true },
          { name: 'period_start', type: 'date', isNullable: false },
          { name: 'period_end', type: 'date', isNullable: false },
          { name: 'activity_value', type: 'decimal', precision: 15, scale: 3, isNullable: false },
          { name: 'activity_unit', type: 'varchar', length: '50', isNullable: false },
          { name: 'emission_factor', type: 'decimal', precision: 15, scale: 6, isNullable: false },
          { name: 'emission_factor_unit', type: 'varchar', length: '50', isNullable: false },
          { name: 'emissions_co2e', type: 'decimal', precision: 15, scale: 3, isNullable: false },
          { name: 'emissions_ch4', type: 'decimal', precision: 15, scale: 3, isNullable: true },
          { name: 'emissions_n2o', type: 'decimal', precision: 15, scale: 3, isNullable: true },
          { name: 'calculation_methodology', type: 'jsonb', isNullable: true },
          { name: 'data_quality', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'calculated_by', type: 'uuid', isNullable: true },
          { name: 'verified_at', type: 'timestamptz', isNullable: true },
          { name: 'verified_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('emission_records', new TableIndex({ name: 'IDX_er_org_scope_category', columnNames: ['organization_id', 'scope', 'category'] }));
    await queryRunner.createIndex('emission_records', new TableIndex({ name: 'IDX_er_org_period', columnNames: ['organization_id', 'period_start', 'period_end'] }));
    await queryRunner.createIndex('emission_records', new TableIndex({ name: 'IDX_er_org_source', columnNames: ['organization_id', 'source_id', 'source_type'] }));
    await queryRunner.createForeignKey('emission_records', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'emission_factors',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: true },
          { name: 'category', type: 'enum', enum: [
            'stationary_combustion', 'mobile_combustion', 'fugitive_emissions', 'process_emissions',
            'purchased_electricity', 'purchased_heat', 'purchased_steam', 'purchased_cooling',
            'purchased_goods_services', 'capital_goods', 'fuel_energy_related', 'upstream_transportation',
            'waste_generated', 'business_travel', 'employee_commuting', 'upstream_leased_assets',
            'downstream_transportation', 'processing_sold_products', 'use_sold_products',
            'end_of_life_treatment', 'downstream_leased_assets', 'franchises', 'investments'
          ], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'subcategory', type: 'varchar', length: '100', isNullable: true },
          { name: 'region', type: 'varchar', length: '100', isNullable: false },
          { name: 'country', type: 'varchar', length: '100', isNullable: true },
          { name: 'value', type: 'decimal', precision: 15, scale: 6, isNullable: false },
          { name: 'unit', type: 'varchar', length: '50', isNullable: false },
          { name: 'source', type: 'varchar', length: '100', isNullable: false },
          { name: 'source_year', type: 'varchar', length: '100', isNullable: true },
          { name: 'uncertainty', type: 'jsonb', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('emission_factors', new TableIndex({ name: 'IDX_ef_org_category_region', columnNames: ['organization_id', 'category', 'region'] }));
    await queryRunner.createIndex('emission_factors', new TableIndex({ name: 'IDX_ef_category_region_active', columnNames: ['category', 'region', 'is_active'] }));
    await queryRunner.createForeignKey('emission_factors', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'sustainability_targets',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'type', type: 'enum', enum: ['absolute_reduction', 'intensity_reduction', 'renewable_energy', 'net_zero', 'science_based', 'custom'], isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'target_value', type: 'decimal', precision: 10, scale: 2, isNullable: false },
          { name: 'target_unit', type: 'varchar', length: '50', isNullable: false },
          { name: 'baseline_value', type: 'decimal', precision: 10, scale: 2, isNullable: true },
          { name: 'baseline_year', type: 'date', isNullable: false },
          { name: 'target_year', type: 'date', isNullable: false },
          { name: 'status', type: 'enum', enum: ['draft', 'active', 'achieved', 'missed', 'archived'], default: "'draft'" },
          { name: 'milestones', type: 'jsonb', isNullable: true },
          { name: 'scope_boundary', type: 'jsonb', isNullable: true },
          { name: 'methodology', type: 'jsonb', isNullable: true },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'approved_at', type: 'timestamptz', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('sustainability_targets', new TableIndex({ name: 'IDX_st_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('sustainability_targets', new TableIndex({ name: 'IDX_st_org_type', columnNames: ['organization_id', 'type'] }));
    await queryRunner.createForeignKey('sustainability_targets', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'sustainability_reports',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'framework', type: 'enum', enum: ['gri', 'sasb', 'tcfd', 'cdp', 'ungc', 'issb', 'esrs', 'custom'], isNullable: false },
          { name: 'reporting_period', type: 'varchar', length: '100', isNullable: false },
          { name: 'period_start', type: 'date', isNullable: false },
          { name: 'period_end', type: 'date', isNullable: false },
          { name: 'status', type: 'enum', enum: ['draft', 'in_review', 'published', 'archived'], default: "'draft'" },
          { name: 'content', type: 'jsonb', isNullable: false },
          { name: 'disclosures', type: 'jsonb', isNullable: true },
          { name: 'metrics', type: 'jsonb', isNullable: true },
          { name: 'file_path', type: 'text', isNullable: true },
          { name: 'prepared_by', type: 'uuid', isNullable: true },
          { name: 'published_at', type: 'timestamptz', isNullable: true },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('sustainability_reports', new TableIndex({ name: 'IDX_sr_org_framework_period', columnNames: ['organization_id', 'framework', 'period_start'] }));
    await queryRunner.createIndex('sustainability_reports', new TableIndex({ name: 'IDX_sr_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createForeignKey('sustainability_reports', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'supplier_sustainability_assessments',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'supplier_id', type: 'uuid', isNullable: false },
          { name: 'assessment_date', type: 'date', isNullable: false },
          { name: 'assessment_type', type: 'enum', enum: ['self_assessment', 'third_party', 'on_site_audit', 'document_review'], isNullable: false },
          { name: 'overall_score', type: 'decimal', precision: 5, scale: 2, isNullable: true },
          { name: 'environmental_score', type: 'jsonb', isNullable: true },
          { name: 'social_score', type: 'jsonb', isNullable: true },
          { name: 'governance_score', type: 'jsonb', isNullable: true },
          { name: 'findings', type: 'jsonb', isNullable: true },
          { name: 'action_plan', type: 'jsonb', isNullable: true },
          { name: 'status', type: 'enum', enum: ['pending', 'in_progress', 'completed', 'approved', 'rejected'], default: "'pending'" },
          { name: 'assessed_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamptz', isNullable: true },
          { name: 'reviewed_by', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('supplier_sustainability_assessments', new TableIndex({ name: 'IDX_ssa_org_supplier', columnNames: ['organization_id', 'supplier_id'] }));
    await queryRunner.createIndex('supplier_sustainability_assessments', new TableIndex({ name: 'IDX_ssa_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('supplier_sustainability_assessments', new TableIndex({ name: 'IDX_ssa_assessment_date', columnNames: ['assessment_date'] }));
    await queryRunner.createForeignKey('supplier_sustainability_assessments', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('supplier_sustainability_assessments', new TableForeignKey({
      columnNames: ['supplier_id'], referencedTableName: 'supplier_profiles', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'product_sustainability',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'product_id', type: 'uuid', isNullable: false },
          { name: 'carbon_footprint', type: 'decimal', precision: 15, scale: 3, isNullable: true },
          { name: 'carbon_footprint_unit', type: 'varchar', length: '50', isNullable: true },
          { name: 'lifecycle_assessment', type: 'jsonb', isNullable: true },
          { name: 'material_composition', type: 'jsonb', isNullable: true },
          { name: 'recyclability', type: 'jsonb', isNullable: true },
          { name: 'circularity_indicators', type: 'jsonb', isNullable: true },
          { name: 'certifications', type: 'jsonb', isNullable: true },
          { name: 'environmental_claims', type: 'jsonb', isNullable: true },
          { name: 'social_claims', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('product_sustainability', new TableIndex({ name: 'IDX_ps_org_product', columnNames: ['organization_id', 'product_id'], isUnique: true }));
    await queryRunner.createIndex('product_sustainability', new TableIndex({ name: 'IDX_ps_org_certification', columnNames: ['organization_id', 'certifications'] }));
    await queryRunner.createForeignKey('product_sustainability', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('product_sustainability', new TableForeignKey({
      columnNames: ['product_id'], referencedTableName: 'products', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'sustainability_initiatives',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '200', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'category', type: 'enum', enum: [
            'energy_efficiency', 'renewable_energy', 'waste_reduction', 'water_conservation',
            'sustainable_procurement', 'green_logistics', 'circular_economy', 'biodiversity',
            'community_engagement', 'employee_wellbeing', 'diversity_inclusion', 'ethical_sourcing', 'custom'
          ], isNullable: false },
          { name: 'status', type: 'enum', enum: ['planned', 'in_progress', 'completed', 'on_hold', 'cancelled'], default: "'planned'" },
          { name: 'estimated_investment', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'actual_investment', type: 'decimal', precision: 15, scale: 2, isNullable: true },
          { name: 'estimated_emission_reduction', type: 'decimal', precision: 15, scale: 3, isNullable: true },
          { name: 'actual_emission_reduction', type: 'decimal', precision: 15, scale: 3, isNullable: true },
          { name: 'kpis', type: 'jsonb', isNullable: true },
          { name: 'start_date', type: 'date', isNullable: true },
          { name: 'target_date', type: 'date', isNullable: true },
          { name: 'completion_date', type: 'date', isNullable: true },
          { name: 'owner_id', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('sustainability_initiatives', new TableIndex({ name: 'IDX_si_org_status', columnNames: ['organization_id', 'status'] }));
    await queryRunner.createIndex('sustainability_initiatives', new TableIndex({ name: 'IDX_si_org_category', columnNames: ['organization_id', 'category'] }));
    await queryRunner.createForeignKey('sustainability_initiatives', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    await queryRunner.createTable(
      new Table({
        name: 'sustainability_analytics',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'gen_random_uuid()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'date', type: 'date', isNullable: false },
          { name: 'metric_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'value', type: 'decimal', precision: 15, scale: 3, isNullable: false },
          { name: 'unit', type: 'varchar', length: '50', isNullable: false },
          { name: 'breakdown', type: 'jsonb', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: true },
          { name: 'created_at', type: 'timestamptz', default: 'now()' },
          { name: 'updated_at', type: 'timestamptz', default: 'now()' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('sustainability_analytics', new TableIndex({ name: 'IDX_sa_org_date', columnNames: ['organization_id', 'date'] }));
    await queryRunner.createIndex('sustainability_analytics', new TableIndex({ name: 'IDX_sa_org_metric', columnNames: ['organization_id', 'metric_type'] }));
    await queryRunner.createForeignKey('sustainability_analytics', new TableForeignKey({
      columnNames: ['organization_id'], referencedTableName: 'organizations', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop tables in reverse order
    await queryRunner.dropTable('sustainability_analytics');
    await queryRunner.dropTable('sustainability_initiatives');
    await queryRunner.dropTable('product_sustainability');
    await queryRunner.dropTable('supplier_sustainability_assessments');
    await queryRunner.dropTable('sustainability_reports');
    await queryRunner.dropTable('sustainability_targets');
    await queryRunner.dropTable('emission_factors');
    await queryRunner.dropTable('emission_records');

    await queryRunner.dropTable('mobile_ab_tests');
    await queryRunner.dropTable('mobile_crash_reports');
    await queryRunner.dropTable('mobile_sessions');
    await queryRunner.dropTable('mobile_analytics_events');
    await queryRunner.dropTable('mobile_feature_flags');
    await queryRunner.dropTable('app_versions');
    await queryRunner.dropTable('push_campaigns');
    await queryRunner.dropTable('push_notifications');
    await queryRunner.dropTable('mobile_devices');

    await queryRunner.dropTable('api_analytics');
    await queryRunner.dropTable('webhook_deliveries');
    await queryRunner.dropTable('webhook_endpoints');
    await queryRunner.dropTable('sandbox_environments');
    await queryRunner.dropTable('developer_application_credentials');
    await queryRunner.dropTable('developer_applications');
    await queryRunner.dropTable('api_documentation');
    await queryRunner.dropTable('api_usage_logs');
    await queryRunner.dropTable('api_keys');
    await queryRunner.dropTable('api_subscriptions');
    await queryRunner.dropTable('api_products');

    await queryRunner.dropTable('marketplace_promotions');
    await queryRunner.dropTable('price_quotes');
    await queryRunner.dropTable('dynamic_pricing_rules');
    await queryRunner.dropTable('group_buy_participants');
    await queryRunner.dropTable('group_buys');
    await queryRunner.dropTable('auction_bids');
    await queryRunner.dropTable('auctions');

    await queryRunner.dropTable('integration_webhooks');
    await queryRunner.dropTable('integration_templates');
    await queryRunner.dropTable('integration_logs');
    await queryRunner.dropTable('integration_mappings');
    await queryRunner.dropTable('integration_syncs');
    await queryRunner.dropTable('integrations');

    await queryRunner.dropTable('trade_finance_credit_limits');
    await queryRunner.dropTable('trade_finance_financiers');
    await queryRunner.dropTable('trade_finance_documents');
    await queryRunner.dropTable('trade_finance_transactions');
    await queryRunner.dropTable('trade_finance_arrangements');

    await queryRunner.dropTable('ai_recommendations');
    await queryRunner.dropTable('ai_anomalies');
    await queryRunner.dropTable('ai_predictions');
    await queryRunner.dropTable('ai_models');
  }
}