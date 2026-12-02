import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PROBLEM_PRIORITY = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type ProblemPriority = (typeof PROBLEM_PRIORITY)[number];

export const PROBLEM_STATUS = [
  'open',
  'investigating',
  'known_error',
  'resolved',
  'closed',
] as const;
export type ProblemStatus = (typeof PROBLEM_STATUS)[number];

export interface ProblemRootCause {
  cause_id: string;
  description: string;
  category: string;
  confidence: number;
  identified_at: string;
  identified_by: string;
}

export interface ProblemWorkaround {
  workaround_id: string;
  description: string;
  effectiveness: 'none' | 'partial' | 'full';
  documented_at: string;
}

@Entity('itsm_problems')
@Check(
  'CHK_itsm_problems_priority',
  "priority IN ('low','medium','high','critical')",
)
@Check(
  'CHK_itsm_problems_status',
  "status IN ('open','investigating','known_error','resolved','closed')",
)
@Index('IDX_itsm_problems_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_itsm_problems_org_priority', ['organization_id', 'priority', 'created_at'])
export class Problem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  problem_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 16, default: 'medium' })
  priority: ProblemPriority;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: ProblemStatus;

  @Column({ type: 'simple-json', default: '[]' })
  root_causes: ProblemRootCause[];

  @Column({ type: 'simple-json', default: '[]' })
  workarounds: ProblemWorkaround[];

  @Column({ type: 'simple-json', default: '[]' })
  related_incident_ids: string[];

  @Column({ type: 'simple-json', default: '[]' })
  related_change_ids: string[];

  @Column({ type: 'text', default: '' })
  resolution_summary: string;

  @Column({ nullable: true })
  resolved_at: Date | null;

  @Column({ nullable: true })
  closed_at: Date | null;

  @Column({ default: 0 })
  version: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
