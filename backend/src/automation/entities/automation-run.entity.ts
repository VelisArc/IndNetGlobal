import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum AutomationRunStatus {
  MATCHED = 'matched',
  FAILED = 'failed',
  THROTTLED = 'throttled',
}

export const AUTOMATION_RUN_SOURCES = ['event', 'schedule', 'manual'] as const;
export type AutomationRunSource = (typeof AUTOMATION_RUN_SOURCES)[number];

@Entity('automation_runs')
@Index('IDX_automation_runs_org_created', ['organization_id', 'created_at'])
@Index('IDX_automation_runs_rule', ['organization_id', 'rule_id', 'created_at'])
export class AutomationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  rule_id: string;

  @Column({ length: 160 })
  rule_name: string;

  @Column({ length: 80 })
  event_type: string;

  @Column({ length: 24 })
  status: AutomationRunStatus;

  @Column({ type: 'varchar', length: 12 })
  source: AutomationRunSource;

  @Column({ length: 80, nullable: true })
  event_id: string | null;

  /**
   * One entry per attempted action. Persisted instead of dropped so operators
   * can see why a notification or task never reached its destination;
   */
  @Column({ type: 'simple-json', default: '[]' })
  action_results: Array<{
    type: string;
    status: 'succeeded' | 'failed' | 'skipped';
    detail?: string;
  }>;

  @Column({ type: 'integer', default: 0 })
  actions_executed: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'text', nullable: true })
  error_message: string | null;

  /** Bounded excerpt of the triggering event, for operator debugging. */
  @Column({ type: 'text', nullable: true })
  context_excerpt: string | null;

  @Column('uuid', { nullable: true })
  triggered_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
