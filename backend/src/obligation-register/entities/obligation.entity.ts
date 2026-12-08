import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Where the obligation originated. Drives the default owner and evidence policy. */
export const OBLIGATION_SOURCE = [
  'contract',
  'regulatory',
  'policy',
  'grant',
  'internal',
  'customer',
  'supplier',
] as const;
export type ObligationSource = (typeof OBLIGATION_SOURCE)[number];

export const OBLIGATION_STATUS = [
  'draft',
  'active',
  'in_progress',
  'blocked',
  'completed',
  'waived',
  'breached',
  'archived',
] as const;
export type ObligationStatus = (typeof OBLIGATION_STATUS)[number];

export const OBLIGATION_PRIORITY = ['critical', 'high', 'medium', 'low'] as const;
export type ObligationPriority = (typeof OBLIGATION_PRIORITY)[number];

export const OBLIGATION_RECURRENCE = [
  'none',
  'daily',
  'weekly',
  'monthly',
  'quarterly',
  'annually',
] as const;
export type ObligationRecurrence = (typeof OBLIGATION_RECURRENCE)[number];

/** Allowed status transitions. Enforced by the service so history stays meaningful. */
export const OBLIGATION_TRANSITIONS: Record<ObligationStatus, ObligationStatus[]> = {
  draft: ['active', 'archived'],
  active: ['in_progress', 'blocked', 'completed', 'waived', 'breached', 'archived'],
  in_progress: ['blocked', 'completed', 'waived', 'breached', 'active'],
  blocked: ['in_progress', 'active', 'waived', 'breached'],
  completed: ['active', 'archived'],
  waived: ['active', 'archived'],
  breached: ['in_progress', 'completed', 'waived', 'archived'],
  archived: ['draft'],
};

@Entity('obligation_register')
@Index('IDX_obligation_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_obligation_org_due', ['organization_id', 'next_due_date'])
@Index('IDX_obligation_org_source', ['organization_id', 'source_type'])
@Index('IDX_obligation_org_owner', ['organization_id', 'owner_user_id'])
export class Obligation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 240 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 24, default: 'internal' })
  source_type: ObligationSource;

  /** Contract ID, regulation ID, grant ID — whatever the source system calls it. */
  @Column({ length: 160, nullable: true })
  source_reference: string;

  /** Party that must perform the obligation. */
  @Column({ length: 200, nullable: true })
  obligor: string;

  /** Party to whom the obligation is owed. */
  @Column({ length: 200, nullable: true })
  obligee: string;

  @Column({ length: 80, nullable: true })
  owner_user_id: string;

  @Column({ length: 160, nullable: true })
  owner_team: string;

  @Column({ length: 16, default: 'medium' })
  priority: ObligationPriority;

  @Column({ length: 20, default: 'draft' })
  status: ObligationStatus;

  @Column({ length: 16, default: 'none' })
  recurrence: ObligationRecurrence;

  @Column({ type: Date, nullable: true })
  start_date: Date;

  @Column({ type: Date, nullable: true })
  due_date: Date;

  @Column({ type: Date, nullable: true })
  next_due_date: Date;

  /** Days before the due date at which reminders start. */
  @Column({ type: 'int', default: 7 })
  reminder_days: number;

  @Column({ default: true })
  auto_escalate: boolean;

  /** 0-100. Recomputed by `scanOverdue` as risk evidence changes. */
  @Column({ type: 'int', default: 0 })
  risk_score: number;

  @Column({ type: 'int', default: 0 })
  breach_count: number;

  @Column({ type: 'int', default: 0 })
  escalation_level: number;

  @Column({ type: 'simple-json', default: '[]' })
  evidence: Record<string, unknown>[];

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, unknown>;

  @Column({ length: 120, nullable: true })
  created_by: string;

  @Column({ type: Date, nullable: true })
  completed_at: Date;

  @Column({ type: Date, nullable: true })
  last_scanned_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
