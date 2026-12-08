import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum IncidentSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum IncidentStatus {
  OPEN = 'open',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
  REOPENED = 'reopened',
}

export enum IncidentType {
  MALWARE = 'malware',
  PHISHING = 'phishing',
  DATA_BREACH = 'data_breach',
  DOS_ATTACK = 'dos_attack',
  INSIDER_THREAT = 'insider_threat',
  UNAUTHORIZED_ACCESS = 'unauthorized_access',
  VULNERABILITY = 'vulnerability',
  POLICY_VIOLATION = 'policy_violation',
}

export enum ResponseAction {
  CONTAIN = 'contain',
  ERADICATE = 'eradicate',
  RECOVER = 'recover',
  MITIGATE = 'mitigate',
  MONITOR = 'monitor',
}

@Entity('security_incidents')
@Index(['organization_id', 'status'])
@Index(['severity'])
@Index(['incident_type'])
@Index(['created_at'])
export class SecurityIncident {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  incident_title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: IncidentType })
  incident_type: IncidentType;

  @Column({ type: 'enum', enum: IncidentSeverity, default: IncidentSeverity.MEDIUM })
  severity: IncidentSeverity;

  @Column({ type: 'enum', enum: IncidentStatus, default: IncidentStatus.OPEN })
  status: IncidentStatus;

  @Column({ type: 'text', nullable: true })
  source: string;

  @Column({ type: 'text', nullable: true })
  source_ip: string;

  @Column({ type: 'text', nullable: true })
  destination_ip: string;

  @Column({ type: 'text', nullable: true })
  affected_assets: string;

  @Column({ type: 'jsonb', default: {} })
  indicators_of_compromise: any;

  @Column({ type: 'jsonb', default: {} })
  attack_vector: any;

  @Column({ type: 'jsonb', default: [] })
  response_actions: any[];

  @Column({ type: 'jsonb', default: [] })
  evidence: any[];

  @Column({ type: 'text', nullable: true })
  assigned_to: string;

  @Column({ type: 'text', nullable: true })
  assigned_team: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  risk_score: number;

  @Column({ type: 'integer', default: 0 })
  impact_scope: number;

  @Column({ type: 'text', nullable: true })
  root_cause: string;

  @Column({ type: 'text', nullable: true })
  resolution_summary: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  detected_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  resolved_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  closed_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('security_alerts')
@Index(['organization_id', 'severity'])
@Index(['status'])
@Index(['created_at'])
export class SecurityAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  incident_id: string;

  @Column({ type: 'varchar' })
  alert_title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: IncidentSeverity, default: IncidentSeverity.MEDIUM })
  severity: IncidentSeverity;

  @Column({ type: 'varchar', default: 'new' })
  status: string;

  @Column({ type: 'text', nullable: true })
  source_system: string;

  @Column({ type: 'jsonb', default: {} })
  alert_data: any;

  @Column({ type: 'text', nullable: true })
  trigger_rule: string;

  @Column({ type: 'boolean', default: false })
  is_false_positive: boolean;

  @Column({ type: 'timestamp with time zone', nullable: true })
  acknowledged_at: Date;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  closed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  closed_by_id: string;

  @CreateDateColumn()
  created_at: Date;
}
