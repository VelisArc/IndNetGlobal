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

export enum DealRotStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  DISMISSED = 'dismissed',
}

export enum DealRotSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('deal_rot_alerts')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'severity'])
@Index(['organization_id', 'deal_id'])
export class DealRotAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  deal_id: string;

  @Column({ type: 'uuid', nullable: true })
  contact_id: string;

  @Column({ type: 'varchar', length: 200 })
  deal_title: string;

  @Column({ type: 'simple-enum', enum: DealRotSeverity })
  severity: DealRotSeverity;

  @Column({ type: 'simple-enum', enum: DealRotStatus, default: DealRotStatus.OPEN })
  status: DealRotStatus;

  @Column({ type: 'int' })
  days_in_stage: number;

  @Column({ type: 'int' })
  threshold_days: number;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'text', nullable: true })
  recommended_action: string;

  @Column({ type: 'uuid', nullable: true })
  acknowledged_by: string;

  @Column({ type: Date, nullable: true })
  acknowledged_at: Date;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
