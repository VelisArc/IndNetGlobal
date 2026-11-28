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
import { Contract } from './contract.entity';
import { Product } from '../../catalog/entities/product.entity';

export enum ContractLineType {
  PRODUCT = 'product',
  SERVICE = 'service',
  SUBSCRIPTION = 'subscription',
  MILESTONE = 'milestone',
  FEE = 'fee',
  DISCOUNT = 'discount',
  TAX = 'tax',
  OTHER = 'other',
}

export enum LineStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('contract_lines')
@Index(['contract_id', 'line_number'])
@Index(['contract_id', 'product_id'])
export class ContractLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  line_number: number;

  @Column({ type: 'varchar', length: 255 })
  description: string;

  @Column({ type: 'text', nullable: true })
  detailed_description: string;

  @Column({
    type: 'enum',
    enum: ContractLineType,
    default: ContractLineType.PRODUCT,
  })
  line_type: ContractLineType;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 1 })
  quantity: number;

  @Column({ type: 'varchar', length: 50, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  total_price: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  discount_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_percent: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  tax_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  net_price: number;

  @Column({ type: 'date', nullable: true })
  start_date: Date;

  @Column({ type: 'date', nullable: true })
  end_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'jsonb', nullable: true })
  pricing_schedule: Array<{
    effective_date: Date;
    quantity_break: number;
    unit_price: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  service_levels: Array<{
    metric: string;
    target: string;
    measurement: string;
    penalty?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  deliverables: Array<{
    description: string;
    due_date: Date;
    acceptance_criteria: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  contract_id: string;

  @ManyToOne(() => Contract, (contract) => contract.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'contract_id' })
  contract: Contract;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  // Computed properties
  get is_active(): boolean {
    const now = new Date();
    const start = this.start_date ? new Date(this.start_date) : new Date(0);
    const end = this.end_date ? new Date(this.end_date) : new Date('2099-12-31');
    return start <= now && end >= now;
  }
}
