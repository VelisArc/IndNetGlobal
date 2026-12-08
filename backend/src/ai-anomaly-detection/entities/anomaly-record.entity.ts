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

export enum AnomalyStatus {
  OPEN = 'open',
  INVESTIGATING = 'investigating',
  RESOLVED_LEGITIMATE = 'resolved_legitimate',
  RESOLVED_FALSE_POSITIVE = 'resolved_false_positive',
  RESOLVED_TRUE_POSITIVE = 'resolved_true_positive',
  DISMISSED = 'dismissed',
}

export enum AnomalySeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('anomaly_records')
@Index(['organization_id', 'entity_type', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'detected_at'])
@Index(['organization_id', 'detection_rule_id'])
export class AnomalyRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 50 })
  entity_type: string;

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ type: 'varchar', length: 100 })
  entity_reference: string;

  @Column({ type: 'varchar', length: 100 })
  anomaly_type: string;

  @Column({ type: 'simple-enum', enum: AnomalySeverity, default: AnomalySeverity.MEDIUM })
  severity: AnomalySeverity;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  anomaly_score: number;

  @Column({ type: 'simple-enum', enum: AnomalyStatus, default: AnomalyStatus.OPEN })
  status: AnomalyStatus;

  @Column('simple-json', { nullable: true })
  detected_values: Record<string, any>;

  @Column('simple-json', { nullable: true })
  expected_values: Record<string, any>;

  @Column('simple-json', { nullable: true })
  evidence: Record<string, any>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  detection_rule_id: string;

  @Column({ type: 'uuid', nullable: true })
  detected_by_rule_id: string;

  @Column({ type: 'uuid', nullable: true })
  assigned_to: string;

  @Column({ type: 'text', nullable: true })
  investigation_notes: string;

  @Column({ type: 'text', nullable: true })
  resolution_reason: string;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @CreateDateColumn({ type: Date })
  detected_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;
}
