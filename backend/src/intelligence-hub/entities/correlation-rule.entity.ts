import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum CorrelationRuleType {
  TEMPORAL = 'temporal',
  CAUSAL = 'causal',
  STATISTICAL = 'statistical',
  SEMANTIC = 'semantic',
  DOMAIN_KNOWLEDGE = 'domain_knowledge',
  ML_DISCOVERED = 'ml_discovered',
}

export enum CorrelationOperator {
  EQUALS = 'equals',
  NOT_EQUALS = 'not_equals',
  GREATER_THAN = 'greater_than',
  LESS_THAN = 'less_than',
  CONTAINS = 'contains',
  PATTERN_MATCH = 'pattern_match',
  TIME_WINDOW = 'time_window',
  SEQUENCE = 'sequence',
  THRESHOLD_CROSS = 'threshold_cross',
  ANOMALY_CO_OCCURRENCE = 'anomaly_co_occurrence',
}

export enum CorrelationAction {
  CREATE_INSIGHT = 'create_insight',
  TRIGGER_ALERT = 'trigger_alert',
  START_WORKFLOW = 'start_workflow',
  NOTIFY_STAKEHOLDERS = 'notify_stakeholders',
  LOG_EVENT = 'log_event',
  UPDATE_METRICS = 'update_metrics',
}

@Entity('correlation_rules')
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'rule_type'])
export class CorrelationRuleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id' })
  organization_id: string;

  @Column({ name: 'name', length: 300 })
  name: string;

  @Column({ name: 'description', type: 'text', nullable: true })
  description: string;

  @Column({
    name: 'rule_type',
    type: 'enum',
    enum: CorrelationRuleType,
  })
  rule_type: CorrelationRuleType;

  @Column({ name: 'source_modules', type: 'jsonb', default: [] })
  source_modules: string[];

  @Column({ name: 'target_modules', type: 'jsonb', default: [] })
  target_modules: string[];

  @Column({ name: 'conditions', type: 'jsonb', default: {} })
  conditions: Record<string, any>;

  @Column({ name: 'operators', type: 'jsonb', default: [] })
  operators: CorrelationOperator[];

  @Column({ name: 'time_window_minutes', type: 'int', default: 60 })
  time_window_minutes: number;

  @Column({ name: 'minimum_occurrences', type: 'int', default: 2 })
  minimum_occurrences: number;

  @Column({ name: 'confidence_threshold', type: 'decimal', precision: 5, scale: 2, default: 70 })
  confidence_threshold: number;

  @Column({ name: 'actions', type: 'jsonb', default: [] })
  actions: CorrelationAction[];

  @Column({ name: 'action_config', type: 'jsonb', default: {} })
  action_config: Record<string, any>;

  @Column({ name: 'is_active', default: true })
  is_active: boolean;

  @Column({ name: 'priority', type: 'int', default: 100 })
  priority: number;

  @Column({ name: 'tags', type: 'jsonb', default: [] })
  tags: string[];

  @Column({ name: 'metadata', type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', nullable: true })
  created_by: string;

  @Column({ name: 'updated_by', nullable: true })
  updated_by: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  @Column({ name: 'last_triggered_at', type: 'timestamptz', nullable: true })
  last_triggered_at: Date;

  @Column({ name: 'trigger_count', type: 'int', default: 0 })
  trigger_count: number;

  @Column({ name: 'success_count', type: 'int', default: 0 })
  success_count: number;

  @Column({ name: 'failure_count', type: 'int', default: 0 })
  failure_count: number;
}