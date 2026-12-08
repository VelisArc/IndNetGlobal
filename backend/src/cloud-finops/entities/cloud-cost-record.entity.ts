import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum CloudProvider {
  AWS = 'aws',
  AZURE = 'azure',
  GCP = 'gcp',
  ORACLE = 'oracle',
  OTHER = 'other',
}

export enum CloudEnvironment {
  PRODUCTION = 'prod',
  STAGING = 'staging',
  DEVELOPMENT = 'dev',
  SANDBOX = 'sandbox',
}

@Entity('cloud_cost_records')
@Index(['organizationId', 'billingDate'])
@Index(['organizationId', 'provider'])
@Index(['organizationId', 'team'])
export class CloudCostRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'enum', enum: CloudProvider, default: CloudProvider.AWS })
  provider: CloudProvider;

  @Column({ nullable: true })
  accountId: string;

  @Column()
  service: string;

  @Column({ nullable: true })
  region: string;

  @Column({ nullable: true })
  costCenter: string;

  @Column({ nullable: true })
  team: string;

  @Column({ type: 'enum', enum: CloudEnvironment, default: CloudEnvironment.PRODUCTION })
  environment: CloudEnvironment;

  @Column({ type: 'decimal', precision: 16, scale: 4, default: 0 })
  usageAmount: number;

  @Column({ nullable: true })
  usageUnit: string;

  @Column({ type: 'decimal', precision: 16, scale: 2, default: 0 })
  costAmount: number;

  @Column({ default: 'USD' })
  currency: string;

  @Column({ nullable: true })
  billingDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  tags: Record<string, string>;

  @Column({ default: false })
  anomalyFlag: boolean;

  @Column({ type: 'decimal', precision: 8, scale: 4, default: 0 })
  anomalyScore: number;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
