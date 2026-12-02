import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum BenchmarkSource {
  INTERNAL_HISTORICAL = 'internal_historical',
  MARKET_DATA = 'market_data',
  INDUSTRY_REPORT = 'industry_report',
  SUPPLIER_QUOTE = 'supplier_quote',
  COMPETITOR_ANALYSIS = 'competitor_analysis',
  PUBLIC_PROCUREMENT = 'public_procurement',
  THIRD_PARTY = 'third_party',
  AI_PREDICTION = 'ai_prediction',
  CROWDSOURCED = 'crowdsourced',
}

export enum BenchmarkStatus {
  DRAFT = 'draft',
  VALIDATED = 'validated',
  APPROVED = 'approved',
  ARCHIVED = 'archived',
  EXPIRED = 'expired',
}

@Entity('price_benchmarks')
@Index(['organization_id', 'category', 'subcategory'])
@Index(['organization_id', 'product_id'])
@Index(['organization_id', 'product_name'])
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'effective_date'])
@Index(['organization_id', 'source'])
export class PriceBenchmark {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  category: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  subcategory: string;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  product_name: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  supplier_name: string;

  @Column({ type: 'varchar', length: 50 })
  specification_hash: string;

  @Column({ type: 'simple-json', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'decimal', precision: 15, scale: 4 })
  benchmark_price: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  currency: string;

  @Column({ type: 'varchar', length: 50 })
  price_uom: string;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  min_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  max_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  median_price: number;

  @Column({ type: 'decimal', precision: 15, scale: 4, nullable: true })
  std_deviation: number;

  @Column({ type: 'int', nullable: true })
  sample_size: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  confidence_level: number;

  @Column({
    type: 'simple-enum',
    enum: BenchmarkSource,
  })
  source: BenchmarkSource;

  @Column({ type: 'varchar', length: 200, nullable: true })
  source_reference: string;

  @Column({ type: 'simple-json', nullable: true })
  source_metadata: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: BenchmarkStatus,
    default: BenchmarkStatus.DRAFT,
  })
  status: BenchmarkStatus;

  @Column({ type: Date })
  effective_date: Date;

  @Column({ type: Date, nullable: true })
  expiry_date: Date;

  @Column({ type: 'simple-json', nullable: true })
  volume_tiers: any[];

  @Column({ type: 'simple-json', nullable: true })
  regional_variations: any[];

  @Column({ type: 'simple-json', nullable: true })
  quality_adjustments: any[];

  @Column({ type: 'simple-json', nullable: true })
  market_context: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  negotiation_guidance: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  validated_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'validated_by' })
  validator: User;

  @Column({ type: Date, nullable: true })
  validated_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}