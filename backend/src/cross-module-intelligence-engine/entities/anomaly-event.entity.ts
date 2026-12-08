import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('anomaly_events')
@Index(['tenantId', 'module', 'detectedAt'])
@Index(['tenantId', 'severity', 'detectedAt'])
@Index(['anomalyType', 'tenantId', 'detectedAt'])
export class AnomalyEvent {
  @PrimaryColumn('uuid')
  anomalyId: string;

  @Column({ length: 100 })
  tenantId: string;

  @Column({ length: 100 })
  module: string;

  @Column({ length: 100 })
  entityId: string;

  @Column({ length: 50 })
  anomalyType: string;

  @Column({ length: 20 })
  severity: string;

  @Column('decimal', { precision: 5, scale: 4 })
  confidence: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  expectedValue: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  actualValue: number;

  @Column('decimal', { precision: 10, scale: 4, nullable: true })
  deviation: number;

  @Column('text')
  description: string;

  @Column('jsonb', { nullable: true })
  context: Record<string, any>;

  @Column('jsonb', { nullable: true })
  remediationSteps: string[];

  @Column('decimal', { precision: 5, scale: 4, nullable: true })
  estimatedImpact: number;

  @Column({ length: 20, default: 'open' })
  status: string;

  @Column({ length: 100, nullable: true })
  assignedTo: string;

  @Column({ nullable: true })
  resolvedAt: Date;

  @CreateDateColumn({ name: 'detected_at' })
  detectedAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}