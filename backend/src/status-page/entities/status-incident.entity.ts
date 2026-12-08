import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INCIDENT_STATUS = [
  'investigating',
  'identified',
  'monitoring',
  'resolved',
  'postmortem',
] as const;
export type IncidentStatus = (typeof INCIDENT_STATUS)[number];

export const INCIDENT_SEVERITY = ['minor', 'major', 'critical'] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITY)[number];

export const COMPONENT_STATUS = [
  'operational',
  'degraded_performance',
  'partial_outage',
  'major_outage',
] as const;
export type ComponentStatus = (typeof COMPONENT_STATUS)[number];

export interface IncidentUpdate {
  timestamp: string;
  status: IncidentStatus;
  message: string;
  author?: string;
}

export interface AffectedComponent {
  component_id: string;
  component_name: string;
  previous_status: ComponentStatus;
  current_status: ComponentStatus;
}

@Entity('status_incidents')
@Index('IDX_status_incidents_org_status', ['organization_id', 'status'])
@Index('IDX_status_incidents_org_severity', ['organization_id', 'severity'])
@Index('IDX_status_incidents_org_start', ['organization_id', 'started_at'])
export class StatusIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40, unique: true })
  incident_number: string;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 16 })
  severity: IncidentSeverity;

  @Column({ type: 'varchar', length: 16, default: 'investigating' })
  status: IncidentStatus;

  @Column({ type: 'simple-json', default: '[]' })
  affected_components: AffectedComponent[];

  @Column({ type: 'simple-json', default: '[]' })
  updates: IncidentUpdate[];

  @Column({ type: 'timestamp' })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  resolved_at: Date | null;

  @Column({ type: 'text', nullable: true })
  postmortem_url: string | null;

  @Column({ type: 'text', nullable: true })
  postmortem_summary: string | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('status_components')
@Index('IDX_status_components_org_status', ['organization_id', 'status'])
export class StatusComponent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 80 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 32, default: 'operational' })
  status: ComponentStatus;

  @Column({ length: 40, nullable: true })
  group_name: string | null;

  @Column({ default: 0 })
  sort_order: number;

  @Column({ default: true })
  visible_on_page: boolean;

  @Column({ type: 'timestamp', nullable: true })
  last_incident_at: Date | null;

  @Column({ nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
