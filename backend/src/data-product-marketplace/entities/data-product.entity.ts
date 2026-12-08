import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  Index, ManyToOne, JoinColumn, OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { DataSubscription } from './data-subscription.entity';
import { DataQualityMetric } from './data-quality-metric.entity';
import { DataProductReview } from './data-product-review.entity';

export enum DataProductStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  DEPRECATED = 'deprecated',
}

export enum DataProductDomain {
  SALES = 'sales',
  FINANCE = 'finance',
  SUPPLY_CHAIN = 'supply_chain',
  HR = 'hr',
  CUSTOMER = 'customer',
  OPERATIONS = 'operations',
  RISK = 'risk',
  PRODUCT = 'product',
}

export enum DataProductFormat {
  TABLE = 'table',
  API = 'api',
  DASHBOARD = 'dashboard',
  MODEL = 'model',
  EVENT_STREAM = 'event_stream',
  DOCUMENT = 'document',
}

export enum DataSensitivity {
  PUBLIC = 'public',
  INTERNAL = 'internal',
  CONFIDENTIAL = 'confidential',
  RESTRICTED = 'restricted',
}

export enum DataPriceModel {
  FREE = 'free',
  INTERNAL = 'internal',
  USAGE_BASED = 'usage_based',
  SUBSCRIPTION = 'subscription',
}

@Entity('data_products')
@Index(['organizationId', 'status'])
@Index(['organizationId', 'domain'])
export class DataProduct {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;

  @Column()
  productCode: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DataProductDomain, default: DataProductDomain.OPERATIONS })
  domain: DataProductDomain;

  @Column({ type: 'enum', enum: DataProductFormat, default: DataProductFormat.TABLE })
  format: DataProductFormat;

  @Column({ type: 'enum', enum: DataProductStatus, default: DataProductStatus.DRAFT })
  @Index()
  status: DataProductStatus;

  @Column({ nullable: true })
  ownerTeam: string;

  @Column({ nullable: true })
  steward: string;

  @Column({ type: 'enum', enum: DataSensitivity, default: DataSensitivity.INTERNAL })
  sensitivity: DataSensitivity;

  @Column({ type: 'jsonb', nullable: true })
  tags: string[];

  @Column({ type: 'jsonb', nullable: true })
  schema: Record<string, any>;

  @Column({ type: 'int', default: 60 })
  freshnessMinutes: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 99.9 })
  slaUptimeTarget: number;

  @Column({ type: 'enum', enum: DataPriceModel, default: DataPriceModel.INTERNAL })
  priceModel: DataPriceModel;

  @Column({ type: 'decimal', precision: 12, scale: 4, default: 0 })
  pricePerUse: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  qualityScore: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  averageRating: number;

  @Column({ type: 'int', default: 0 })
  usageCount: number;

  @Column({ type: 'int', default: 0 })
  subscriptionCount: number;

  @Column({ default: false })
  archived: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => DataSubscription, (s) => s.product)
  subscriptions: DataSubscription[];

  @OneToMany(() => DataQualityMetric, (m) => m.product)
  qualityMetrics: DataQualityMetric[];

  @OneToMany(() => DataProductReview, (r) => r.product)
  reviews: DataProductReview[];
}
