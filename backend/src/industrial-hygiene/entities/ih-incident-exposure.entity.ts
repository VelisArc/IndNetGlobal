import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const IH_INCIDENT_TYPES = [
  'spill',
  'leak',
  'overexposure',
  'asphyxiation',
  'skin_contact',
] as const;
export type IhIncidentType = (typeof IH_INCIDENT_TYPES)[number];

export const IH_INCIDENT_STATUSES = [
  'reported',
  'under_investigation',
  'medical_review',
  'closed',
] as const;
export type IhIncidentStatus = (typeof IH_INCIDENT_STATUSES)[number];

/** Acute exposure event: spill, leak, overexposure, asphyxiation or skin contact. */
@Entity('ih_incidents')
@Check(
  'CHK_ih_incident_type',
  "event_type IN ('spill','leak','overexposure','asphyxiation','skin_contact')",
)
@Check(
  'CHK_ih_incident_status',
  "status IN ('reported','under_investigation','medical_review','closed')",
)
@Check('CHK_ih_incident_values', 'estimated_dose >= 0')
@Index('UQ_ih_incident_number', ['organization_id', 'incident_number'], {
  unique: true,
})
@Index('IDX_ih_incident_org_status', ['organization_id', 'status', 'occurred_at'])
@Index('IDX_ih_incident_org_worker', ['organization_id', 'worker_id'])
@Index('IDX_ih_incident_org_agent', ['organization_id', 'agent_id'])
export class IhIncidentExposure {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  incident_number: string;

  @Column('uuid')
  worker_id: string;

  @Column({ length: 200, default: '' })
  worker_name: string;

  @Column('uuid', { nullable: true })
  agent_id: string | null;

  @Column({ length: 40, default: '' })
  agent_code: string;

  @Column({ length: 200, default: '' })
  agent_name: string;

  @Column({ type: 'varchar', length: 20, default: 'overexposure' })
  event_type: IhIncidentType;

  @Column({ type: 'timestamptz' })
  occurred_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  reported_at: Date | null;

  @Column({ type: 'decimal', precision: 16, scale: 4, default: 0 })
  estimated_dose: number;

  @Column({ type: 'varchar', length: 12, default: '' })
  dose_unit: string;

  @Column({ type: 'boolean', default: false })
  medical_followup: boolean;

  @Column({ length: 120, default: '' })
  investigation_ref: string;

  @Column({ type: 'varchar', length: 20, default: 'reported' })
  status: IhIncidentStatus;

  @Column({ length: 120, default: '' })
  location: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}