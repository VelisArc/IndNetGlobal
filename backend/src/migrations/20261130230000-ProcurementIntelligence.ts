import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class ProcurementIntelligence1699999999999 implements MigrationInterface {
  name = 'ProcurementIntelligence1699999999999';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create procurement_intelligence_insights table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_insights',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'title', type: 'varchar', length: '500', isNullable: false },
          { name: 'description', type: 'text', isNullable: false },
          { name: 'type', type: 'varchar', length: '100', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'draft'" },
          { name: 'priority', type: 'varchar', length: '50', isNullable: false },
          { name: 'recommendation_type', type: 'varchar', length: '100', isNullable: false },
          { name: 'data_sources', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'analysis', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'recommendation', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'impact', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'implementation', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'validation', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'metadata', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_by', type: 'uuid', isNullable: true },
          { name: 'approved_by', type: 'uuid', isNullable: true },
          { name: 'reviewed_at', type: 'timestamp', isNullable: true },
          { name: 'approved_at', type: 'timestamp', isNullable: true },
          { name: 'implemented_at', type: 'timestamp', isNullable: true },
          { name: 'expires_at', type: 'timestamp', isNullable: true },
          { name: 'tags', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'permissions', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create procurement_intelligence_dashboards table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_dashboards',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'layout', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'widgets', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'filters', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'refresh_interval', type: 'int', isNullable: false, default: 300 },
          { name: 'is_default', type: 'boolean', isNullable: false, default: false },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create procurement_intelligence_reports table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_reports',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: '255', isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'type', type: 'varchar', length: '50', isNullable: false },
          { name: 'frequency', type: 'varchar', length: '50', isNullable: false },
          { name: 'format', type: 'varchar', length: '50', isNullable: false },
          { name: 'sections', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'recipients', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'schedule', type: 'jsonb', isNullable: true },
          { name: 'created_by', type: 'uuid', isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create procurement_intelligence_alerts table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_alerts',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'insight_id', type: 'uuid', isNullable: true },
          { name: 'title', type: 'varchar', length: '255', isNullable: false },
          { name: 'message', type: 'text', isNullable: false },
          { name: 'severity', type: 'varchar', length: '50', isNullable: false },
          { name: 'status', type: 'varchar', length: '50', isNullable: false, default: "'active'" },
          { name: 'triggered_at', type: 'timestamp', isNullable: false, default: 'now()' },
          { name: 'acknowledged_at', type: 'timestamp', isNullable: true },
          { name: 'acknowledged_by', type: 'uuid', isNullable: true },
          { name: 'resolved_at', type: 'timestamp', isNullable: true },
          { name: 'resolved_by', type: 'uuid', isNullable: true },
          { name: 'metadata', type: 'jsonb', isNullable: false, default: "'{}'" },
        ],
      }),
      true,
    );

    // Create procurement_intelligence_benchmarks table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_benchmarks',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'category', type: 'varchar', length: '100', isNullable: false },
          { name: 'metric', type: 'varchar', length: '100', isNullable: false },
          { name: 'value', type: 'numeric', precision: 15, scale: 4, isNullable: false },
          { name: 'unit', type: 'varchar', length: '50', isNullable: false },
          { name: 'percentile', type: 'int', isNullable: false },
          { name: 'peer_group', type: 'varchar', length: '100', isNullable: false },
          { name: 'source', type: 'varchar', length: '255', isNullable: false },
          { name: 'date', type: 'timestamp', isNullable: false },
          { name: 'metadata', type: 'jsonb', isNullable: false, default: "'{}'" },
        ],
      }),
      true,
    );

    // Create procurement_intelligence_market table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_market',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'category', type: 'varchar', length: '100', isNullable: false },
          { name: 'region', type: 'varchar', length: '100', isNullable: false },
          { name: 'trend', type: 'varchar', length: '50', isNullable: false },
          { name: 'price_index', type: 'numeric', precision: 10, scale: 4, isNullable: false },
          { name: 'supply_demand_ratio', type: 'numeric', precision: 10, scale: 4, isNullable: false },
          { name: 'key_drivers', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'forecast', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'sources', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'confidence', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create procurement_intelligence_supplier table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_supplier',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'supplier_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'performance_score', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'risk_score', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'financial_health', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'operational_metrics', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'compliance_status', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'sustainability_score', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'innovation_score', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'relationship_strength', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'recommendations', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'last_updated', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create procurement_intelligence_category table
    await queryRunner.createTable(
      new Table({
        name: 'procurement_intelligence_category',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', default: 'uuid_generate_v4()' },
          { name: 'category_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'total_spend', type: 'numeric', precision: 15, scale: 2, isNullable: false },
          { name: 'supplier_count', type: 'int', isNullable: false },
          { name: 'contract_coverage', type: 'numeric', precision: 5, scale: 2, isNullable: false },
          { name: 'maverick_spend', type: 'numeric', precision: 15, scale: 2, isNullable: false },
          { name: 'savings_potential', type: 'numeric', precision: 15, scale: 2, isNullable: false },
          { name: 'risk_level', type: 'varchar', length: '50', isNullable: false },
          { name: 'market_trends', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'supplier_landscape', type: 'jsonb', isNullable: false, default: "'{}'" },
          { name: 'recommendations', type: 'jsonb', isNullable: false, default: "'[]'" },
          { name: 'last_updated', type: 'timestamp', isNullable: false, default: 'now()' },
        ],
      }),
      true,
    );

    // Create indexes
    await queryRunner.createIndex(
      'procurement_intelligence_insights',
      new TableIndex({ name: 'idx_pi_insights_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'procurement_intelligence_insights',
      new TableIndex({ name: 'idx_pi_insights_org_type', columnNames: ['organization_id', 'type'] }),
    );
    await queryRunner.createIndex(
      'procurement_intelligence_insights',
      new TableIndex({ name: 'idx_pi_insights_org_priority', columnNames: ['organization_id', 'priority'] }),
    );
    await queryRunner.createIndex(
      'procurement_intelligence_insights',
      new TableIndex({ name: 'idx_pi_insights_org_created_by', columnNames: ['organization_id', 'created_by'] }),
    );
    await queryRunner.createIndex(
      'procurement_intelligence_insights',
      new TableIndex({ name: 'idx_pi_insights_org_created_at', columnNames: ['organization_id', 'created_at'] }),
    );

    await queryRunner.createIndex(
      'procurement_intelligence_dashboards',
      new TableIndex({ name: 'idx_pi_dashboards_org_default', columnNames: ['organization_id', 'is_default'] }),
    );

    await queryRunner.createIndex(
      'procurement_intelligence_reports',
      new TableIndex({ name: 'idx_pi_reports_org_type', columnNames: ['organization_id', 'type'] }),
    );

    await queryRunner.createIndex(
      'procurement_intelligence_alerts',
      new TableIndex({ name: 'idx_pi_alerts_org_status', columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createIndex(
      'procurement_intelligence_alerts',
      new TableIndex({ name: 'idx_pi_alerts_insight', columnNames: ['insight_id'] }),
    );
    await queryRunner.createIndex(
      'procurement_intelligence_alerts',
      new TableIndex({ name: 'idx_pi_alerts_triggered', columnNames: ['triggered_at'] }),
    );

    await queryRunner.createIndex(
      'procurement_intelligence_benchmarks',
      new TableIndex({ name: 'idx_pi_benchmarks_category_metric', columnNames: ['category', 'metric'] }),
    );
    await queryRunner.createIndex(
      'procurement_intelligence_benchmarks',
      new TableIndex({ name: 'idx_pi_benchmarks_date', columnNames: ['date'] }),
    );

    await queryRunner.createIndex(
      'procurement_intelligence_market',
      new TableIndex({ name: 'idx_pi_market_category_region', columnNames: ['category', 'region'] }),
    );

    await queryRunner.createIndex(
      'procurement_intelligence_supplier',
      new TableIndex({ name: 'idx_pi_supplier_org_supplier', columnNames: ['organization_id', 'supplier_id'] }),
    );

    await queryRunner.createIndex(
      'procurement_intelligence_category',
      new TableIndex({ name: 'idx_pi_category_org_category', columnNames: ['organization_id', 'category_id'] }),
    );

    // Create foreign keys
    await queryRunner.createForeignKey(
      'procurement_intelligence_insights',
      new TableForeignKey({
        name: 'fk_pi_insights_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_insights',
      new TableForeignKey({
        name: 'fk_pi_insights_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_insights',
      new TableForeignKey({
        name: 'fk_pi_insights_reviewed_by',
        columnNames: ['reviewed_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_insights',
      new TableForeignKey({
        name: 'fk_pi_insights_approved_by',
        columnNames: ['approved_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'procurement_intelligence_dashboards',
      new TableForeignKey({
        name: 'fk_pi_dashboards_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_dashboards',
      new TableForeignKey({
        name: 'fk_pi_dashboards_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'procurement_intelligence_reports',
      new TableForeignKey({
        name: 'fk_pi_reports_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_reports',
      new TableForeignKey({
        name: 'fk_pi_reports_created_by',
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'procurement_intelligence_alerts',
      new TableForeignKey({
        name: 'fk_pi_alerts_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_alerts',
      new TableForeignKey({
        name: 'fk_pi_alerts_insight',
        columnNames: ['insight_id'],
        referencedTableName: 'procurement_intelligence_insights',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_alerts',
      new TableForeignKey({
        name: 'fk_pi_alerts_acknowledged_by',
        columnNames: ['acknowledged_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );
    await queryRunner.createForeignKey(
      'procurement_intelligence_alerts',
      new TableForeignKey({
        name: 'fk_pi_alerts_resolved_by',
        columnNames: ['resolved_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }),
    );

    await queryRunner.createForeignKey(
      'procurement_intelligence_supplier',
      new TableForeignKey({
        name: 'fk_pi_supplier_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );

    await queryRunner.createForeignKey(
      'procurement_intelligence_category',
      new TableForeignKey({
        name: 'fk_pi_category_organization',
        columnNames: ['organization_id'],
        referencedTableName: 'organizations',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropForeignKey('procurement_intelligence_category', 'fk_pi_category_organization');
    await queryRunner.dropForeignKey('procurement_intelligence_supplier', 'fk_pi_supplier_organization');
    await queryRunner.dropForeignKey('procurement_intelligence_alerts', 'fk_pi_alerts_resolved_by');
    await queryRunner.dropForeignKey('procurement_intelligence_alerts', 'fk_pi_alerts_acknowledged_by');
    await queryRunner.dropForeignKey('procurement_intelligence_alerts', 'fk_pi_alerts_insight');
    await queryRunner.dropForeignKey('procurement_intelligence_alerts', 'fk_pi_alerts_organization');
    await queryRunner.dropForeignKey('procurement_intelligence_reports', 'fk_pi_reports_created_by');
    await queryRunner.dropForeignKey('procurement_intelligence_reports', 'fk_pi_reports_organization');
    await queryRunner.dropForeignKey('procurement_intelligence_dashboards', 'fk_pi_dashboards_created_by');
    await queryRunner.dropForeignKey('procurement_intelligence_dashboards', 'fk_pi_dashboards_organization');
    await queryRunner.dropForeignKey('procurement_intelligence_insights', 'fk_pi_insights_approved_by');
    await queryRunner.dropForeignKey('procurement_intelligence_insights', 'fk_pi_insights_reviewed_by');
    await queryRunner.dropForeignKey('procurement_intelligence_insights', 'fk_pi_insights_created_by');
    await queryRunner.dropForeignKey('procurement_intelligence_insights', 'fk_pi_insights_organization');

    await queryRunner.dropIndex('procurement_intelligence_category', 'idx_pi_category_org_category');
    await queryRunner.dropIndex('procurement_intelligence_supplier', 'idx_pi_supplier_org_supplier');
    await queryRunner.dropIndex('procurement_intelligence_market', 'idx_pi_market_category_region');
    await queryRunner.dropIndex('procurement_intelligence_benchmarks', 'idx_pi_benchmarks_date');
    await queryRunner.dropIndex('procurement_intelligence_benchmarks', 'idx_pi_benchmarks_category_metric');
    await queryRunner.dropIndex('procurement_intelligence_alerts', 'idx_pi_alerts_triggered');
    await queryRunner.dropIndex('procurement_intelligence_alerts', 'idx_pi_alerts_insight');
    await queryRunner.dropIndex('procurement_intelligence_alerts', 'idx_pi_alerts_org_status');
    await queryRunner.dropIndex('procurement_intelligence_reports', 'idx_pi_reports_org_type');
    await queryRunner.dropIndex('procurement_intelligence_dashboards', 'idx_pi_dashboards_org_default');
    await queryRunner.dropIndex('procurement_intelligence_insights', 'idx_pi_insights_org_created_at');
    await queryRunner.dropIndex('procurement_intelligence_insights', 'idx_pi_insights_org_created_by');
    await queryRunner.dropIndex('procurement_intelligence_insights', 'idx_pi_insights_org_priority');
    await queryRunner.dropIndex('procurement_intelligence_insights', 'idx_pi_insights_org_type');
    await queryRunner.dropIndex('procurement_intelligence_insights', 'idx_pi_insights_org_status');

    await queryRunner.dropTable('procurement_intelligence_category');
    await queryRunner.dropTable('procurement_intelligence_supplier');
    await queryRunner.dropTable('procurement_intelligence_market');
    await queryRunner.dropTable('procurement_intelligence_benchmarks');
    await queryRunner.dropTable('procurement_intelligence_alerts');
    await queryRunner.dropTable('procurement_intelligence_reports');
    await queryRunner.dropTable('procurement_intelligence_dashboards');
    await queryRunner.dropTable('procurement_intelligence_insights');
  }
}