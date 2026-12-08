import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { FpnaPlan } from './fpna-plan.entity';

export enum VarianceAlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  CRITICAL = 'critical',
}

export enum VarianceAlertStatus {
  OPEN = 'open',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
}

@Entity('fpna_variance_alerts')
@Index(['organizationId', 'planId'])
@Index(['organizationId', 'status'])
export class FpnaVarianceAlert {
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
  planId: string;

  @ManyToOne(() => FpnaPlan, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'planId' })
  plan: FpnaPlan;

  @Column({ type: 'uuid', nullable: true })
  budgetLineId: string;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 15 })
  thresholdPercent: number;

  @Column({ type: 'enum', enum: VarianceAlertSeverity, default: VarianceAlertSeverity.WARNING })
  severity: VarianceAlertSeverity;

  @Column()
  title: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'enum', enum: VarianceAlertStatus, default: VarianceAlertStatus.OPEN })
  status: VarianceAlertStatus;

  @Column({ type: 'uuid', nullable: true })
  resolvedBy: string;

  @Column({ nullable: true })
  resolvedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
