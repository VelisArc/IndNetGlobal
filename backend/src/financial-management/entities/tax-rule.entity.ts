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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TaxType {
  GST = 'gst',
  VAT = 'vat',
  SALES_TAX = 'sales_tax',
  WITHHOLDING = 'withholding',
  CUSTOM = 'custom',
}

export enum TaxRuleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Entity('tax_rules')
@Index(['organization_id', 'tax_type', 'status'])
@Index(['organization_id', 'country_code', 'state_code'])
@Index(['organization_id', 'effective_from'])
export class TaxRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'varchar', length: 100 })
  rule_name: string;

  @Column({ type: 'simple-enum', enum: TaxType })
  tax_type: TaxType;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  rate_percent: number;

  @Column({ type: 'varchar', length: 10, nullable: true })
  country_code: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  state_code: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  tax_code: string;

  @Column({ type: 'boolean', default: false })
  is_inclusive: boolean;

  @Column({ type: 'boolean', default: true })
  applies_to_goods: boolean;

  @Column({ type: 'boolean', default: true })
  applies_to_services: boolean;

  @Column({ type: Date })
  effective_from: Date;

  @Column({ type: Date, nullable: true })
  effective_to: Date;

  @Column({ type: 'simple-enum', enum: TaxRuleStatus, default: TaxRuleStatus.ACTIVE })
  status: TaxRuleStatus;

  @Column('simple-json', { nullable: true })
  exemptions: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
