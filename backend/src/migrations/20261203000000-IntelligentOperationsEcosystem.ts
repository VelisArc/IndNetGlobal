import {
  MigrationInterface,
  QueryRunner,
  Table,
  TableIndex,
} from 'typeorm';

export class IntelligentOperationsEcosystem20261203000000 implements MigrationInterface {
  name = 'IntelligentOperationsEcosystem20261203000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // --- operational_metrics ---
    await queryRunner.createTable(
      new Table({
        name: 'operational_metrics',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: 200, isNullable: false },
          { name: 'display_name', type: 'varchar', length: 200, isNullable: true },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'module', type: 'varchar', length: 200, isNullable: false },
          { name: 'metric_type', type: 'varchar', length: 60, default: "'gauge'" },
          { name: 'unit', type: 'varchar', length: 100, default: "'count'" },
          { name: 'source_entity', type: 'varchar', length: 100, isNullable: true },
          { name: 'source_field', type: 'varchar', length: 200, isNullable: true },
          { name: 'aggregation', type: 'varchar', length: 100, default: "'count'" },
          { name: 'time_window', type: 'varchar', length: 20, default: "'24h'" },
          { name: 'filters', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'target_value', type: 'decimal', precision: 18, scale: 4, isNullable: true },
          { name: 'warning_threshold', type: 'decimal', precision: 18, scale: 4, isNullable: true },
          { name: 'critical_threshold', type: 'decimal', precision: 18, scale: 4, isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_operational_metrics_org_module', tableNames: ['operational_metrics'], columnNames: ['organization_id', 'module'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_operational_metrics_org_active', tableNames: ['operational_metrics'], columnNames: ['organization_id', 'is_active'] }),
    );

    // --- operational_snapshots ---
    await queryRunner.createTable(
      new Table({
        name: 'operational_snapshots',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'metric_id', type: 'uuid', isNullable: false },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'value', type: 'decimal', precision: 24, scale: 6, isNullable: false },
          { name: 'timestamp', type: 'timestamp', isNullable: false },
          { name: 'period', type: 'varchar', length: 20, isNullable: false },
          { name: 'metadata', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_operational_snapshots_metric_ts', tableNames: ['operational_snapshots'], columnNames: ['metric_id', 'timestamp'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_operational_snapshots_org_ts', tableNames: ['operational_snapshots'], columnNames: ['organization_id', 'timestamp'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_operational_snapshots_period', tableNames: ['operational_snapshots'], columnNames: ['period'] }),
    );

    // --- module_health ---
    await queryRunner.createTable(
      new Table({
        name: 'module_health',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'module', type: 'varchar', length: 100, isNullable: false },
          { name: 'status', type: 'varchar', length: 20, default: "'unknown'" },
          { name: 'response_time_ms', type: 'int', isNullable: true },
          { name: 'error_rate', type: 'decimal', precision: 5, scale: 2, isNullable: true },
          { name: 'last_check', type: 'timestamp', isNullable: true },
          { name: 'details', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_module_health_org_module', tableNames: ['module_health'], columnNames: ['organization_id', 'module'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_module_health_status', tableNames: ['module_health'], columnNames: ['status'] }),
    );

    // --- alert_rules ---
    await queryRunner.createTable(
      new Table({
        name: 'alert_rules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: 200, isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'metric_id', type: 'uuid', isNullable: true },
          { name: 'condition', type: 'varchar', length: 20, default: "'gt'" },
          { name: 'threshold_value', type: 'decimal', precision: 18, scale: 4, isNullable: false },
          { name: 'severity', type: 'varchar', length: 20, default: "'warning'" },
          { name: 'notification_channels', type: 'json', isNullable: true, default: "'[]'" },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'cooldown_minutes', type: 'int', default: 60 },
          { name: 'last_triggered', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_alert_rules_org_active', tableNames: ['alert_rules'], columnNames: ['organization_id', 'is_active'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_alert_rules_metric_id', tableNames: ['alert_rules'], columnNames: ['metric_id'] }),
    );

    // --- alerts ---
    await queryRunner.createTable(
      new Table({
        name: 'alerts',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'rule_id', type: 'uuid', isNullable: true },
          { name: 'metric_id', type: 'uuid', isNullable: true },
          { name: 'severity', type: 'varchar', length: 20, default: "'warning'" },
          { name: 'title', type: 'varchar', length: 300, isNullable: false },
          { name: 'message', type: 'text', isNullable: false },
          { name: 'status', type: 'varchar', length: 20, default: "'open'" },
          { name: 'acknowledged_by', type: 'uuid', isNullable: true },
          { name: 'acknowledged_at', type: 'timestamp', isNullable: true },
          { name: 'resolved_by', type: 'uuid', isNullable: true },
          { name: 'resolved_at', type: 'timestamp', isNullable: true },
          { name: 'triggered_at', type: 'timestamp', isNullable: false },
          { name: 'context', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_alerts_org_status', tableNames: ['alerts'], columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_alerts_rule_id', tableNames: ['alerts'], columnNames: ['rule_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_alerts_severity', tableNames: ['alerts'], columnNames: ['severity'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_alerts_triggered_at', tableNames: ['alerts'], columnNames: ['triggered_at'] }),
    );

    // --- dashboard_widgets ---
    await queryRunner.createTable(
      new Table({
        name: 'dashboard_widgets',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'dashboard_name', type: 'varchar', length: 100, isNullable: false },
          { name: 'widget_type', type: 'varchar', length: 50, isNullable: false },
          { name: 'title', type: 'varchar', length: 200, isNullable: false },
          { name: 'config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'position_x', type: 'int', default: 0 },
          { name: 'position_y', type: 'int', default: 0 },
          { name: 'width', type: 'int', default: 2 },
          { name: 'height', type: 'int', default: 2 },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_dashboard_widgets_org_dash', tableNames: ['dashboard_widgets'], columnNames: ['organization_id', 'dashboard_name'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_dashboard_widgets_org_active', tableNames: ['dashboard_widgets'], columnNames: ['organization_id', 'is_active'] }),
    );

    // --- business_rules ---
    await queryRunner.createTable(
      new Table({
        name: 'business_rules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: 200, isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'status', type: 'varchar', length: 20, default: "'draft'" },
          { name: 'trigger_type', type: 'varchar', length: 20, isNullable: false },
          { name: 'trigger_config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'conditions', type: 'json', isNullable: true, default: "'[]'" },
          { name: 'actions', type: 'json', isNullable: true, default: "'[]'" },
          { name: 'priority', type: 'int', default: 0 },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'execution_count', type: 'int', default: 0 },
          { name: 'last_executed', type: 'timestamp', isNullable: true },
          { name: 'last_error', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_business_rules_org_status', tableNames: ['business_rules'], columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_business_rules_trigger', tableNames: ['business_rules'], columnNames: ['trigger_type'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_business_rules_active', tableNames: ['business_rules'], columnNames: ['is_active'] }),
    );

    // --- rule_executions ---
    await queryRunner.createTable(
      new Table({
        name: 'rule_executions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'rule_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'varchar', length: 20, default: "'pending'" },
          { name: 'trigger_data', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'results', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'duration_ms', type: 'int', isNullable: true },
          { name: 'started_at', type: 'timestamp', isNullable: false },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_rule_executions_org_rule', tableNames: ['rule_executions'], columnNames: ['organization_id', 'rule_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_rule_executions_status', tableNames: ['rule_executions'], columnNames: ['status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_rule_executions_started', tableNames: ['rule_executions'], columnNames: ['started_at'] }),
    );

    // --- rule_schedules ---
    await queryRunner.createTable(
      new Table({
        name: 'rule_schedules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'rule_id', type: 'uuid', isNullable: false },
          { name: 'cron_expression', type: 'varchar', length: 100, isNullable: false },
          { name: 'timezone', type: 'varchar', length: 80, default: "'UTC'" },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'next_run_at', type: 'timestamp', isNullable: true },
          { name: 'last_run_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_rule_schedules_org_rule', tableNames: ['rule_schedules'], columnNames: ['organization_id', 'rule_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_rule_schedules_next_run', tableNames: ['rule_schedules'], columnNames: ['next_run_at'] }),
    );

    // --- report_templates ---
    await queryRunner.createTable(
      new Table({
        name: 'report_templates',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'name', type: 'varchar', length: 200, isNullable: false },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'category', type: 'varchar', length: 50, default: "'custom'" },
          { name: 'query_config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'chart_type', type: 'varchar', length: 20, default: "'table'" },
          { name: 'chart_config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'export_formats', type: 'json', isNullable: true, default: "'[\"pdf\", \"excel\", \"csv\"]'" },
          { name: 'status', type: 'varchar', length: 20, default: "'active'" },
          { name: 'is_public', type: 'boolean', default: false },
          { name: 'created_by', type: 'uuid', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_templates_org_cat', tableNames: ['report_templates'], columnNames: ['organization_id', 'category'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_templates_org_status', tableNames: ['report_templates'], columnNames: ['organization_id', 'status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_templates_created_by', tableNames: ['report_templates'], columnNames: ['created_by'] }),
    );

    // --- report_executions ---
    await queryRunner.createTable(
      new Table({
        name: 'report_executions',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'template_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'varchar', length: 20, default: "'pending'" },
          { name: 'parameters', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'row_count', type: 'int', isNullable: true },
          { name: 'file_url', type: 'varchar', length: 500, isNullable: true },
          { name: 'file_format', type: 'varchar', length: 10, isNullable: true },
          { name: 'file_size_bytes', type: 'int', isNullable: true },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'started_at', type: 'timestamp', isNullable: false },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_executions_org_template', tableNames: ['report_executions'], columnNames: ['organization_id', 'template_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_executions_status', tableNames: ['report_executions'], columnNames: ['status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_executions_started', tableNames: ['report_executions'], columnNames: ['started_at'] }),
    );

    // --- report_schedules ---
    await queryRunner.createTable(
      new Table({
        name: 'report_schedules',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'template_id', type: 'uuid', isNullable: false },
          { name: 'cron_expression', type: 'varchar', length: 100, isNullable: false },
          { name: 'timezone', type: 'varchar', length: 80, default: "'UTC'" },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'next_run_at', type: 'timestamp', isNullable: true },
          { name: 'last_run_at', type: 'timestamp', isNullable: true },
          { name: 'delivery_config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_schedules_org_template', tableNames: ['report_schedules'], columnNames: ['organization_id', 'template_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_schedules_next_run', tableNames: ['report_schedules'], columnNames: ['next_run_at'] }),
    );

    // --- report_deliveries ---
    await queryRunner.createTable(
      new Table({
        name: 'report_deliveries',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'execution_id', type: 'uuid', isNullable: false },
          { name: 'channel', type: 'varchar', length: 20, isNullable: false },
          { name: 'recipient', type: 'varchar', length: 300, isNullable: false },
          { name: 'status', type: 'varchar', length: 20, default: "'pending'" },
          { name: 'sent_at', type: 'timestamp', isNullable: true },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_deliveries_org_exec', tableNames: ['report_deliveries'], columnNames: ['organization_id', 'execution_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_deliveries_channel', tableNames: ['report_deliveries'], columnNames: ['channel'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_deliveries_status', tableNames: ['report_deliveries'], columnNames: ['status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_report_deliveries_sent_at', tableNames: ['report_deliveries'], columnNames: ['sent_at'] }),
    );

    // --- integration_connectors ---
    await queryRunner.createTable(
      new Table({
        name: 'integration_connectors',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: true },
          { name: 'name', type: 'varchar', length: 200, isNullable: false },
          { name: 'type', type: 'varchar', length: 50, isNullable: false },
          { name: 'provider', type: 'varchar', length: 100, isNullable: false },
          { name: 'category', type: 'varchar', length: 20, default: "'prebuilt'" },
          { name: 'description', type: 'text', isNullable: true },
          { name: 'icon', type: 'varchar', length: 100, isNullable: true },
          { name: 'config_schema', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'auth_schema', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'default_config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'supported_operations', type: 'json', isNullable: true, default: "'[]'" },
          { name: 'supported_events', type: 'json', isNullable: true, default: "'[]'" },
          { name: 'rate_limits', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'documentation_url', type: 'varchar', length: 500, isNullable: true },
          { name: 'version', type: 'varchar', length: 20, default: "'1.0.0'" },
          { name: 'is_official', type: 'boolean', default: false },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'install_count', type: 'int', default: 0 },
          { name: 'rating', type: 'decimal', precision: 3, scale: 2, isNullable: true },
          { name: 'tags', type: 'json', isNullable: true, default: "'[]'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_connectors_type', tableNames: ['integration_connectors'], columnNames: ['type'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_connectors_category', tableNames: ['integration_connectors'], columnNames: ['category'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_connectors_official', tableNames: ['integration_connectors'], columnNames: ['is_official'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_connectors_active', tableNames: ['integration_connectors'], columnNames: ['is_active'] }),
    );

    // --- integration_instances ---
    await queryRunner.createTable(
      new Table({
        name: 'integration_instances',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'connector_id', type: 'uuid', isNullable: false },
          { name: 'connector_name', type: 'varchar', length: 200, isNullable: false },
          { name: 'connector_type', type: 'varchar', length: 100, isNullable: false },
          { name: 'connector_provider', type: 'varchar', length: 100, isNullable: false },
          { name: 'name', type: 'varchar', length: 200, isNullable: false },
          { name: 'status', type: 'varchar', length: 20, default: "'draft'" },
          { name: 'config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'credentials', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'field_mappings', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'sync_config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'webhook_config', type: 'json', isNullable: true, default: "'{}'" },
          { name: 'last_sync_at', type: 'timestamp', isNullable: true },
          { name: 'last_successful_sync_at', type: 'timestamp', isNullable: true },
          { name: 'consecutive_failures', type: 'int', default: 0 },
          { name: 'last_error', type: 'varchar', length: 1000, isNullable: true },
          { name: 'health_status', type: 'varchar', length: 20, default: "'down'" },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
          { name: 'updated_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_instances_org_conn', tableNames: ['integration_instances'], columnNames: ['organization_id', 'connector_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_instances_status', tableNames: ['integration_instances'], columnNames: ['status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_instances_health', tableNames: ['integration_instances'], columnNames: ['health_status'] }),
    );

    // --- integration_syncs ---
    await queryRunner.createTable(
      new Table({
        name: 'integration_syncs',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'instance_id', type: 'uuid', isNullable: false },
          { name: 'status', type: 'varchar', length: 20, default: "'pending'" },
          { name: 'records_processed', type: 'int', default: 0 },
          { name: 'records_succeeded', type: 'int', default: 0 },
          { name: 'records_failed', type: 'int', default: 0 },
          { name: 'error_message', type: 'text', isNullable: true },
          { name: 'started_at', type: 'timestamp', isNullable: false },
          { name: 'completed_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_syncs_org_instance', tableNames: ['integration_syncs'], columnNames: ['organization_id', 'instance_id'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_syncs_status', tableNames: ['integration_syncs'], columnNames: ['status'] }),
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_syncs_started', tableNames: ['integration_syncs'], columnNames: ['started_at'] }),
    );

    // --- integration_mappings ---
    await queryRunner.createTable(
      new Table({
        name: 'integration_mappings',
        columns: [
          { name: 'id', type: 'uuid', isPrimary: true, generationStrategy: 'uuid', isGenerated: true },
          { name: 'organization_id', type: 'uuid', isNullable: false },
          { name: 'instance_id', type: 'uuid', isNullable: false },
          { name: 'source_field', type: 'varchar', length: 200, isNullable: false },
          { name: 'target_field', type: 'varchar', length: 200, isNullable: false },
          { name: 'transform', type: 'text', isNullable: true },
          { name: 'is_active', type: 'boolean', default: true },
          { name: 'created_at', type: 'timestamp', default: 'now()' },
        ],
      }),
      true,
    );
    await queryRunner.createTableIndex(
      new TableIndex({ name: 'IDX_integration_mappings_org_instance', tableNames: ['integration_mappings'], columnNames: ['organization_id', 'instance_id'] }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('integration_mappings');
    await queryRunner.dropTable('integration_syncs');
    await queryRunner.dropTable('integration_instances');
    await queryRunner.dropTable('integration_connectors');
    await queryRunner.dropTable('report_deliveries');
    await queryRunner.dropTable('report_schedules');
    await queryRunner.dropTable('report_executions');
    await queryRunner.dropTable('report_templates');
    await queryRunner.dropTable('rule_schedules');
    await queryRunner.dropTable('rule_executions');
    await queryRunner.dropTable('business_rules');
    await queryRunner.dropTable('dashboard_widgets');
    await queryRunner.dropTable('alerts');
    await queryRunner.dropTable('alert_rules');
    await queryRunner.dropTable('module_health');
    await queryRunner.dropTable('operational_snapshots');
    await queryRunner.dropTable('operational_metrics');
  }
}

