import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/** State of a single runbook execution. */
export type RunbookExecutionStatus =
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'partially_completed';

/** Per-step outcome recorded while a runbook executes. */
export interface RunbookStepOutcome {
  step_id: string;
  status: 'skipped' | 'succeeded' | 'failed';
  started_at: string;
  finished_at?: string;
  output?: string;
  error?: string;
}

/**
 * One execution of a runbook against a live condition. Executions are the only
 * source of truth for "does this procedure actually work", so every attempt —
 * including the failures — is recorded with its per-step outcome.
 */
@Entity('reliability_runbook_executions')
@Index(['organization_id', 'runbook_id', 'created_at'])
@Index(['organization_id', 'status'])
export class RunbookExecution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  runbook_id: string;

  @Column({ length: 200, nullable: true })
  trigger_signature: string;

  @Column({ length: 100, nullable: true })
  incident_id: string;

  @Column({ length: 20, default: 'running' })
  status: RunbookExecutionStatus;

  /** Role or user that started the execution. */
  @Column({ length: 100, nullable: true })
  started_by: string;

  @Column({ type: Date })
  started_at: Date;

  @Column({ type: Date, nullable: true })
  finished_at: Date;

  /** Minutes from start to finish, computed at completion. */
  @Column({ type: 'int', nullable: true })
  duration_minutes: number;

  @Column({ type: 'simple-json', nullable: true })
  step_outcomes: RunbookStepOutcome[];

  @Column({ length: 1000, nullable: true })
  summary: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}