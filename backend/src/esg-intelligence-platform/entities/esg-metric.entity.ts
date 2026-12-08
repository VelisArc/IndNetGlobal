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

export enum ESGPillar {
  ENVIRONMENTAL = 'environmental',
  SOCIAL = 'social',
  GOVERNANCE = 'governance',
}

export enum ESGMetricCategory {
  CARBON_EMISSIONS = 'carbon_emissions',
  ENERGY_CONSUMPTION = 'energy_consumption',
  WATER_USAGE = 'water_usage',
  WASTE_GENERATION = 'waste_generation',
  DIVERSITY_INCLUSION = 'diversity_inclusion',
  LABOR_PRACTICES = 'labor_practices',
  COMMUNITY_IMPACT = 'community_impact',
  BOARD_DIVERSITY = 'board_diversity',
  EXECUTIVE_COMPENSATION = 'executive_compensation',
  ETHICS_COMPLIANCE = 'ethics_compliance',
}

export enum ESGMetricStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

export enum ESGDataSource {
  MANUAL = 'manual',
  IOT_SENSOR = 'iot_sensor',
  ENTERPRISE_SYSTEM = 'enterprise_system',
  THIRD_PARTY = 'third_party',
  UTILITY_BILL = 'utility_bill',
}

@Entity('esg_metrics')
@Index(['organization_id', 'status'])
@Index(['pillar'])
@Index(['category'])
@Index(['created_at'])
export class ESGMetric {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ESGPillar })
  pillar: ESGPillar;

  @Column({ type: 'enum', enum: ESGMetricCategory })
  category: ESGMetricCategory;

  @Column({ type: 'enum', enum: ESGMetricStatus, default: ESGMetricStatus.DRAFT })
  status: ESGMetricStatus;

  @Column({ type: 'enum', enum: ESGDataSource, default: ESGDataSource.MANUAL })
  data_source: ESGDataSource;

  @Column({ type: 'varchar' })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  current_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  target_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  baseline_value: number;

  @Column({ type: 'date', nullable: true })
  measurement_date: Date;

  @Column({ type: 'date', nullable: true })
  target_date: Date;

  @Column({ type: 'jsonb', default: {} })
  calculation_methodology: any;

  @Column({ type: 'jsonb', default: [] })
  data_points: any[];

  @Column({ type: 'jsonb', default: [] })
  thresholds: any[];

  @Column({ type: 'jsonb', default: {} })
  reporting_frameworks: any;

  @Column({ type: 'jsonb', default: [] })
  tags: string[];

  @Column({ type: 'jsonb', default: [] })
  owners: string[];

  @Column({ type: 'integer', default: 0 })
  update_frequency_days: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  data_quality_score: number;

  @Column({ type: 'text', nullable: true })
  last_updated_by: string;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_updated_at: Date;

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

@Entity('esg_metric_snapshots')
@Index(['organization_id', 'metric_id'])
@Index(['snapshot_date'])
export class ESGMetricSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  metric_id: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  value: number;

  @Column({ type: 'date' })
  snapshot_date: Date;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'text', nullable: true })
  source: string;

  @CreateDateColumn()
  created_at: Date;
}
