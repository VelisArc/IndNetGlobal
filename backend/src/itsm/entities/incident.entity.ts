import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INCIDENT_PRIORITY = [
  'low',
  'medium',
  'high',
  'critical',
] as const;
export type IncidentPriority = (typeof INCIDENT_PRIORITY)[number];

export const INCIDENT_STATUS = [
  'open',
  'in_progress',
  'pending_user',
  'resolved',
  'closed',
  'reopened',
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUS)[number];

export const INCIDENT_CATEGORY = [
  'incident',
  'service_request',
  'problem',
  'change_request',
] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORY)[number];

export interface IncidentAssignment {
  assignee_id?: string | null;
  assignee_name?: string | null;
  assignee_email?: string | null;
  assigned_at?: string | null;
  assigned_by?: string | null;
}

export interface IncidentSLA {
  priority: IncidentPriority;
  response_due: string | null;
  resolution_due: string | null;
  first_response_at: string | null;
  resolved_at: string | null;
  breached: boolean;
}

@Entity('itsm_incidents')
@Check(
  'CHK_itsm_incidents_priority',
  "priority IN ('low','medium','high','critical')",
)
@Check(
  'CHK_itsm_incidents_status',
  "status IN ('open','in_progress','pending_user','resolved','closed','reopened')",
)
@Check(
  'CHK_itsm_incidents_category',
  "category IN ('incident','service_request','problem','change_request')",
)
@Index('IDX_itsm_incidents_org_status', [
  'organization_id',
  'status',
  'created_at',
])
@Index('IDX_itsm_incidents_org_priority', [
  'organization_id',
  'priority',
  'created_at',
])
export class Incident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  incident_number: string;

  @Column({ length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  category: IncidentCategory;

  @Column({ type: 'varchar', length: 24, default: 'open' })
  status: IncidentStatus;

  @Column({ type: 'varchar', length: 16, default: 'medium' })
  priority: IncidentPriority;

  @Column({ length: 200, nullable: true })
  requester_id: string | null;

  @Column({ length: 200, nullable: true })
  requester_name: string | null;

  @Column({ type: 'simple-json', default: null, nullable: true })
  assignment: IncidentAssignment | null;

  @Column({ type: 'simple-json', default: null, nullable: true })
  sla: IncidentSLA | null;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ type: 'simple-json', default: '[]' })
  related_links: Array<{ type: string; id: string; label: string }>;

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
