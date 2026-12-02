import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/** A single ordered step inside a runbook. */
export interface RunbookStep {
  id: string;
  title: string;
  /** Shell command, API call, or operational instruction. */
  action: string;
  /** 'automated' steps can be executed by the orchestrator; 'manual' cannot. */
  kind: 'manual' | 'automated';
  /** Rollback action for this step when it is part of a remediation. */
  rollback?: string;
  /** Approximate minutes this step should take. */
  expected_minutes?: number;
}

/** A single alert-signature entry the runbook is designed to answer. */
export interface RunbookTrigger {
  /** Alert name / metric signature, e.g. "order-api 5xx > 1% for 5m". */
  signature: string;
  /** Optional severity threshold this trigger applies to. */
  severity?: 'sev1' | 'sev2' | 'sev3' | 'sev4';
}

/**
 * An operational runbook: a repeatable, versioned procedure for responding to a
 * known condition. Runbooks are the primary interface between an SLO/alert and
 * the human or automated action that resolves it.
 */
@Entity('reliability_runbooks')
@Index(['organization_id', 'service_name', 'status'])
@Index(['organization_id', 'name'], { unique: true })
export class Runbook {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  service_name: string;

  @Column({ length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 20, default: 'draft' })
  status: 'draft' | 'active' | 'deprecated';

  @Column({ type: 'simple-json', nullable: true })
  triggers: RunbookTrigger[];

  @Column({ type: 'simple-json', nullable: true })
  steps: RunbookStep[];

  /** Roles permitted to execute this runbook. */
  @Column({ type: 'simple-json', nullable: true })
  on_call_roles: string[];

  /** Times this runbook has been executed, used for gap detection. */
  @Column({ type: 'int', default: 0 })
  execution_count: number;

  @Column({ type: Date, nullable: true })
  last_executed_at: Date;

  @Column({ type: Date, nullable: true })
  last_reviewed_at: Date;

  @Column({ type: 'int', default: 0 })
  version: number;

  @Column({ length: 500, nullable: true })
  review_notes: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}