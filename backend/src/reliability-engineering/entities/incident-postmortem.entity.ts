import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/** Blameless severity banding used by the postmortem workflow. */
export type IncidentSeverity = 'sev1' | 'sev2' | 'sev3' | 'sev4';

/** Blameless postmortem state machine. */
export type PostmortemStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived';

/** A single remediation action tracked to completion. */
export interface PostmortemActionItem {
  id: string;
  description: string;
  owner_role: string;
  due_date?: string;
  status: 'open' | 'in_progress' | 'done' | 'cancelled';
  linked_task_url?: string;
}

/** Contributing factor taxonomy entry. */
export interface PostmortemFactor {
  category: string;
  description: string;
  /** Whether the organisation had a control for this factor. */
  mitigated: boolean;
}

/**
 * A blameless postmortem. Incidents are learning devices, not fault-finding:
 * every field is about the system, never about an individual.
 */
@Entity('reliability_postmortems')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'started_at'])
export class IncidentPostmortem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 120 })
  service_name: string;

  @Column({ length: 200 })
  title: string;

  @Column({ length: 10 })
  severity: IncidentSeverity;

  @Column({ length: 20, default: 'draft' })
  status: PostmortemStatus;

  @Column({ type: Date })
  started_at: Date;

  @Column({ type: Date })
  detected_at: Date;

  @Column({ type: Date, nullable: true })
  mitigated_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  /** Minutes from detection to mitigation, computed at write time. */
  @Column({ type: 'int', nullable: true })
  time_to_mitigate_minutes: number;

  /** Minutes from detection to resolution, computed at write time. */
  @Column({ type: 'int', nullable: true })
  time_to_resolve_minutes: number;

  @Column({ length: 500 })
  customer_impact: string;

  /** Plain-language timeline of what happened, oldest first. */
  @Column({ type: 'simple-json', nullable: true })
  timeline: Array<{ at: string; event: string; actor_role?: string }>;

  @Column({ type: 'simple-json', nullable: true })
  contributing_factors: PostmortemFactor[];

  @Column({ type: 'simple-json', nullable: true })
  action_items: PostmortemActionItem[];

  @Column({ type: 'simple-json', nullable: true })
  what_went_well: string[];

  @Column({ type: 'simple-json', nullable: true })
  lessons_learned: string[];

  @Column({ length: 1000, nullable: true })
  notes: string;

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}