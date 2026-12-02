import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum CustomerSegment {
  CHAMPIONS = 'champions',
  LOYAL = 'loyal',
  POTENTIAL = 'potential',
  AT_RISK = 'at_risk',
  CHURNED = 'churned',
  NEW = 'new',
}

export enum CustomerTier {
  PLATINUM = 'platinum',
  GOLD = 'gold',
  SILVER = 'silver',
  BRONZE = 'bronze',
}

@Entity('cdp_customer_profiles')
@Index(['organization_id', 'customer_code'], { unique: true })
@Index(['organization_id', 'segment'])
@Index(['organization_id', 'tier'])
@Index(['organization_id', 'lifecycle_stage'])
export class CustomerProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organization_id: string;

  @Column({ name: 'customer_code', type: 'varchar', length: 100 })
  customer_code: string;

  @Column({ name: 'external_id', type: 'varchar', length: 100, nullable: true })
  external_id: string | null;

  @Column({ name: 'first_name', type: 'varchar', length: 100, nullable: true })
  first_name: string | null;

  @Column({ name: 'last_name', type: 'varchar', length: 100, nullable: true })
  last_name: string | null;

  @Column({ name: 'email', type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ name: 'phone', type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  @Column({ name: 'company', type: 'varchar', length: 255, nullable: true })
  company: string | null;

  @Column({
    name: 'segment',
    type: 'simple-enum',
    enum: CustomerSegment,
    default: CustomerSegment.NEW,
  })
  segment: CustomerSegment;

  @Column({
    name: 'tier',
    type: 'simple-enum',
    enum: CustomerTier,
    default: CustomerTier.BRONZE,
  })
  tier: CustomerTier;

  @Column({ name: 'lifecycle_stage', type: 'varchar', length: 50, default: 'prospect' })
  lifecycle_stage: string;

  @Column({ name: 'total_spend', type: 'decimal', precision: 14, scale: 2, default: 0 })
  total_spend: number;

  @Column({ name: 'order_count', type: 'int', default: 0 })
  order_count: number;

  @Column({ name: 'last_order_date', type: Date, nullable: true })
  last_order_date: Date | null;

  @Column({ name: 'first_order_date', type: Date, nullable: true })
  first_order_date: Date | null;

  @Column({ name: 'avg_order_value', type: 'decimal', precision: 12, scale: 2, default: 0 })
  avg_order_value: number;

  @Column({ name: 'customer_lifetime_value', type: 'decimal', precision: 14, scale: 2, default: 0 })
  customer_lifetime_value: number;

  @Column({ name: 'churn_risk_score', type: 'int', default: 0, comment: '0-100' })
  churn_risk_score: number;

  @Column({ name: 'total_orders', type: 'int', default: 0 })
  total_orders: number;

  @Column({ name: 'total_returned', type: 'int', default: 0 })
  total_returned: number;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'metadata', type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ name: 'tags', type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ name: 'address', type: 'simple-json', nullable: true })
  address: Record<string, any> | null;

  @Column({ name: 'preferences', type: 'simple-json', default: '{}' })
  preferences: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  created_at: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at: Date;

  get full_name(): string | null {
    if (this.first_name && this.last_name) return `${this.first_name} ${this.last_name}`;
    if (this.first_name) return this.first_name;
    if (this.last_name) return this.last_name;
    return null;
  }
}
