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
import { SupplierDiversityProfileEntity } from './supplier-diversity-profile.entity';

export enum SpendPeriod {
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  ANNUAL = 'annual',
  YTD = 'ytd',
  CUSTOM = 'custom',
}

export enum SpendCategory {
  DIRECT = 'direct',
  INDIRECT = 'indirect',
  CAPEX = 'capex',
  OPEX = 'opex',
  SERVICES = 'services',
  GOODS = 'goods',
  CONSTRUCTION = 'construction',
  IT = 'it',
  MARKETING = 'marketing',
  LOGISTICS = 'logistics',
  OTHER = 'other',
}

@Entity('supplier_diversity_spend_analyses')
@Index(['profile_id', 'period'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['category', 'diversity_category'])
export class SpendAnalysisEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  profile_id: string;

  @ManyToOne(() => SupplierDiversityProfileEntity, (p) => p.spend_analyses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: SupplierDiversityProfileEntity;

  @Column({ type: 'uuid' })
  organization_id: string; // Buyer organization

  @Column({
    type: 'enum',
    enum: SpendPeriod,
  })
  period: SpendPeriod;

  @Column()
  period_start: Date;

  @Column()
  period_end: Date;

  @Column({
    type: 'enum',
    enum: SpendCategory,
    default: SpendCategory.OTHER,
  })
  category: SpendCategory;

  @Column({ length: 100, nullable: true })
  diversity_category: string; // Specific diversity category

  @Column({ length: 100, nullable: true })
  naics_code: string;

  @Column({ length: 100, nullable: true })
  supplier_name: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_organization_id: string;

  @Column('numeric', { precision: 20, scale: 2 })
  spend_amount: number;

  @Column({ length: 20, default: 'USD' })
  currency: string;

  @Column({ default: 0 })
  transaction_count: number;

  @Column({ default: 0 })
  contract_count: number;

  @Column({ nullable: true })
  tier: number; // 1 = direct, 2 = subcontractor, etc;

  @Column({ type: 'jsonb', nullable: true })
  contract_details: {
    contract_number: string;
    contract_type: string;
    start_date: Date;
    end_date: Date;
    value: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  payment_terms: {
    terms: string;
    avg_days_to_pay: number;
    early_payment_discount: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  compliance: {
    diversity_goal_met: boolean;
    goal_percentage: number;
    actual_percentage: number;
    shortfall_amount: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
