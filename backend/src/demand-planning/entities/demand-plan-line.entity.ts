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
import { DemandPlan } from './demand-plan.entity';
import { Product } from '../../catalog/entities/product.entity';

@Entity('demand_plan_lines')
@Index(['demand_plan_id', 'product_id'])
@Index(['demand_plan_id', 'period'])
export class DemandPlanLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  @Index()
  period: number;

  @Column({ type: 'date' })
  period_start_date: Date;

  @Column({ type: 'date' })
  period_end_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  forecasted_demand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  planned_demand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  confirmed_demand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  supply_commitment: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  safety_stock: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  projected_inventory: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  net_requirement: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  recommended_order_qty: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  actual_demand: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  variance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  variance_percentage: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  warehouse_id: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  warehouse_name: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  customer_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  customer_name: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  demand_plan_id: string;

  @ManyToOne(() => DemandPlan, (plan) => plan.lines, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'demand_plan_id' })
  demand_plan: DemandPlan;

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
  get is_stockout_risk(): boolean {
    return this.projected_inventory < this.safety_stock;
  }

  get service_level_risk(): 'high' | 'medium' | 'low' {
    if (this.projected_inventory <= 0) return 'high';
    if (this.projected_inventory < this.safety_stock) return 'medium';
    return 'low';
  }
}