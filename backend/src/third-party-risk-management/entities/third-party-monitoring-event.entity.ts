import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { ThirdParty } from './third-party.entity';

export enum MonitoringEventType {
  ADVERSE_MEDIA = 'adverse_media',
  BREACH = 'breach',
  REGULATORY_ACTION = 'regulatory_action',
  FINANCIAL_DISTRESS = 'financial_distress',
  OWNERSHIP_CHANGE = 'ownership_change',
  SANCTION_MATCH = 'sanction_match',
  ESG_VIOLATION = 'esg_violation',
}

export enum MonitoringSeverity {
  CRITICAL = 'critical',
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
  INFO = 'info',
}

export enum MonitoringEventStatus {
  NEW = 'new',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
}

export const MONITORING_SEVERITY_DELTA: Record<MonitoringSeverity, number> = {
  [MonitoringSeverity.CRITICAL]: 25,
  [MonitoringSeverity.HIGH]: 15,
  [MonitoringSeverity.MEDIUM]: 8,
  [MonitoringSeverity.LOW]: 3,
  [MonitoringSeverity.INFO]: 0,
};

@Entity('third_party_monitoring_events')
@Index(['organizationId', 'partyId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'severity'])
export class ThirdPartyMonitoringEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  partyId: string;

  @ManyToOne(() => ThirdParty, (p) => p.monitoringEvents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'partyId' })
  party: ThirdParty;

  @Column({ type: 'enum', enum: MonitoringEventType })
  eventType: MonitoringEventType;

  @Column({ type: 'enum', enum: MonitoringSeverity, default: MonitoringSeverity.MEDIUM })
  severity: MonitoringSeverity;

  @Column({ nullable: true })
  source: string;

  @Column()
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ nullable: true })
  eventDate: Date;

  @Column({ type: 'enum', enum: MonitoringEventStatus, default: MonitoringEventStatus.NEW })
  status: MonitoringEventStatus;

  @Column({ type: 'int', default: 0 })
  riskDelta: number;

  @Column({ type: 'jsonb', nullable: true })
  evidence: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
