import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Risk } from './risk.entity';

export const INCIDENT_SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export type IncidentSeverity = (typeof INCIDENT_SEVERITIES)[number];

export const INCIDENT_STATUSES = ['reported', 'investigating', 'resolved', 'closed', 'reopened'] as const;
export type IncidentStatus = (typeof INCIDENT_STATUSES)[number];

@Entity('rm_risk_incidents')
@Index(['risk_id'])
@Index(['status'])
@Index(['severity'])
export class RiskIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  risk_id: string;

  @Column({ type: 'varchar', length: 60 })
  incident_number: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  severity: IncidentSeverity;

  @Column({ type: 'varchar', length: 30, default: 'reported' })
  status: IncidentStatus;

  @Column({ type: Date })
  incident_date: Date;

  @Column({ type: Date, nullable: true })
  reported_date: Date | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  reported_by: string | null;

  @Column({ type: 'text', default: '' })
  impact: string;

  @Column({ type: 'text', default: '' })
  root_cause: string;

  @Column({ type: 'text', default: '' })
  corrective_action: string;

  @Column({ type: 'text', default: '' })
  preventive_action: string;

  @Column({ type: Date, nullable: true })
  resolved_date: Date | null;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @ManyToOne(() => Risk, (risk) => risk.incidents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;
}
