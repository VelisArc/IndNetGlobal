import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const EHS_INCIDENT_TYPES = [
  'injury',
  'near_miss',
  'property_damage',
  'environmental_spill',
  'fire',
  'chemical_exposure',
  'ergonomic',
  'vehicle',
  'security',
  'other',
] as const;

export const EHS_INCIDENT_SEVERITIES = ['minor', 'moderate', 'serious', 'critical', 'fatality'] as const;
export const EHS_INCIDENT_STATUSES = ['reported', 'investigating', 'corrective_action', 'closed', 'reopened'] as const;

export type EhsIncidentType = (typeof EHS_INCIDENT_TYPES)[number];
export type EhsIncidentSeverity = (typeof EHS_INCIDENT_SEVERITIES)[number];
export type EhsIncidentStatus = (typeof EHS_INCIDENT_STATUSES)[number];

@Entity('ehs_incidents')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'incident_date'])
export class EhsIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  organization_id: string;

  @Column({ type: 'varchar', length: 60 })
  incident_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 40 })
  incident_type: EhsIncidentType;

  @Column({ type: 'varchar', length: 20, default: 'minor' })
  severity: EhsIncidentSeverity;

  @Column({ type: 'varchar', length: 30, default: 'reported' })
  status: EhsIncidentStatus;

  @Column({ type: Date })
  incident_date: Date;

  @Column({ type: Date, nullable: true })
  reported_date: Date | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  reported_by: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  location: string | null;

  @Column({ type: 'text', default: '' })
  department: string;

  @Column({ type: 'text', default: '' })
  injured_party: string;

  @Column({ type: 'text', default: '' })
  nature_of_injury: string;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column({ type: 'text', default: '' })
  preventive_action: string;

  @Column({ type: 'int', default: 0 })
  lost_work_days: number;

  @Column({ type: 'int', default: 0 })
  restricted_work_days: number;

  @Column({ type: 'text', default: '' })
  witness_statements: string;

  @Column({ type: 'text', nullable: true })
  photos_url: string | null;

  @Column({ type: 'text', default: '' })
  regulatory_report_required: string;

  @Column({ type: 'boolean', default: false })
  is_recordable: boolean;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'varchar', length: 160, nullable: true })
  created_by: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  updated_by: string | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
