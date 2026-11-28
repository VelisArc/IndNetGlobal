import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
  OneToMany,
} from 'typeorm';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TaxType {
  SALES_TAX = 'sales_tax',
  VAT = 'vat',
  GST = 'gst',
  HST = 'hst',
  PST = 'pst',
  QST = 'qst',
  WITHHOLDING_TAX = 'withholding_tax',
  EXCISE_TAX = 'excise_tax',
  CUSTOM_DUTY = 'custom_duty',
  OTHER = 'other',
}

export enum TaxApplicationType {
  PERCENTAGE = 'percentage',
  FIXED_AMOUNT = 'fixed_amount',
  TIERED = 'tiered',
}

@Entity('tax_rates')
@Index(['organization_id', 'code'], { unique: true })
@Index(['organization_id', 'is_active'])
@Index(['organization_id', 'tax_type'])
@Index(['country', 'region', 'is_active'])
export class TaxRate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: TaxType,
    default: TaxType.SALES_TAX,
  })
  tax_type: TaxType;

  @Column({
    type: 'enum',
    enum: TaxApplicationType,
    default: TaxApplicationType.PERCENTAGE,
  })
  application_type: TaxApplicationType;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  rate: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  fixed_amount: number;

  @Column({ type: 'jsonb', nullable: true })
  tiered_rates: Array<{
    min_amount: number;
    max_amount: number;
    rate: number;
  }>;

  @Column({ type: 'varchar', length: 2, nullable: true })
  @Index()
  country: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  region: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  @Index()
  postal_code: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  city: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: false })
  is_compound: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  parent_tax_rate_id: string;

  @ManyToOne(() => TaxRate, (tr) => tr.children, { nullable: true })
  @JoinColumn({ name: 'parent_tax_rate_id' })
  parent_tax_rate: TaxRate;

  @OneToMany(() => TaxRate, (tr) => tr.parent_tax_rate)
  children: TaxRate[];

  @Column({ type: 'date', nullable: true })
  effective_from: Date;

  @Column({ type: 'date', nullable: true })
  effective_to: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  gl_account_code: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  gl_account_id: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get effective_rate(): number {
    if (this.application_type === TaxApplicationType.PERCENTAGE) {
      return this.rate;
    }
    return 0;
  }

  get is_currently_effective(): boolean {
    const now = new Date();
    if (this.effective_from && new Date(this.effective_from) > now) return false;
    if (this.effective_to && new Date(this.effective_to) < now) return false;
    return this.is_active;
  }
}
