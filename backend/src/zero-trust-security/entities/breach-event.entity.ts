import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum BreachEventType {
  BRUTE_FORCE = 'brute_force',
  CREDENTIAL_STUFFING = 'credential_stuffing',
  ANOMALOUS_LOGIN = 'anomalous_login',
  IMPOSSIBLE_TRAVEL = 'impossible_travel',
  TOKEN_ABUSE = 'token_abuse',
  PRIVILEGE_ESCALATION = 'privilege_escalation',
  DATA_EXFILTRATION = 'data_exfiltration',
  SUSPICIOUS_API_USAGE = 'suspicious_api_usage',
}

export enum BreachSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum BreachStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  RESOLVED = 'resolved',
  FALSE_POSITIVE = 'false_positive',
}

@Entity('breach_events')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'event_type', 'severity'])
@Index(['organization_id', 'detected_at'])
export class BreachEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'simple-enum', enum: BreachEventType })
  event_type: BreachEventType;

  @Column({ type: 'simple-enum', enum: BreachSeverity })
  severity: BreachSeverity;

  @Column({ type: 'simple-enum', enum: BreachStatus, default: BreachStatus.OPEN })
  status: BreachStatus;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'varchar', length: 45 })
  source_ip: string;

  @Column({ type: 'text', nullable: true })
  user_agent: string;

  @Column('simple-json', { nullable: true })
  indicators: Record<string, any>;

  @Column({ type: Date })
  detected_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @Column({ type: 'text', nullable: true })
  resolution_note: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
