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

export enum InsightType {
  TREND = 'trend',
  ANOMALY = 'anomaly',
  CORRELATION = 'correlation',
  FORECAST = 'forecast',
  OUTLIER = 'outlier',
  SEASONALITY = 'seasonality',
  BENCHMARK = 'benchmark',
}

export enum InsightSeverity {
  INFO = 'info',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum InsightStatus {
  NEW = 'new',
  REVIEWED = 'reviewed',
  ACTIONED = 'actioned',
  DISMISSED = 'dismissed',
  ARCHIVED = 'archived',
}

@Entity('ai_insights')
@Index(['organization_id', 'status'])
@Index(['insight_type'])
@Index(['severity'])
@Index(['created_at'])
export class Insight {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: InsightType })
  insight_type: InsightType;

  @Column({ type: 'enum', enum: InsightSeverity, default: InsightSeverity.MEDIUM })
  severity: InsightSeverity;

  @Column({ type: 'enum', enum: InsightStatus, default: InsightStatus.NEW })
  status: InsightStatus;

  @Column({ type: 'text', nullable: true })
  source_module: string;

  @Column({ type: 'uuid', nullable: true })
  source_entity_id: string;

  @Column({ type: 'jsonb', default: {} })
  data_points: any;

  @Column({ type: 'jsonb', default: {} })
  metrics: any;

  @Column({ type: 'jsonb', default: [] })
  recommendations: any[];

  @Column({ type: 'jsonb', default: {} })
  visual_config: any;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  confidence_score: number;

  @Column({ type: 'text', nullable: true })
  dismissed_reason: string;

  @Column({ type: 'uuid', nullable: true })
  dismissed_by_id: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  dismissed_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  actioned_at: Date;

  @Column({ type: 'uuid', nullable: true })
  actioned_by_id: string;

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

@Entity('insight_digests')
@Index(['organization_id', 'status'])
@Index(['digest_date'])
export class InsightDigest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar', default: 'daily' })
  frequency: string;

  @Column({ type: 'date' })
  digest_date: Date;

  @Column({ type: 'text', default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', default: [] })
  insight_ids: string[];

  @Column({ type: 'integer', default: 0 })
  total_insights: number;

  @Column({ type: 'jsonb', default: {} })
  summary: any;

  @Column({ type: 'text', nullable: true })
  delivery_channel: string;

  @Column({ type: 'jsonb', default: [] })
  recipients: string[];

  @Column({ type: 'timestamp with time zone', nullable: true })
  sent_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
