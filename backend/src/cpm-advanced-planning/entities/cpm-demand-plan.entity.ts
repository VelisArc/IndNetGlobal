import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const DEMAND_PLAN_STATUS = ['planned', 'buffered', 'committed', 'released', 'expired'] as const;
export type DemandPlanStatus = (typeof DEMAND_PLAN_STATUS)[number];

export const DEMAND_SOURCE = ['forecast', 'sales_order', 'rfq', 'campaign', 'promotion', 'manual'] as const;
export type DemandSource = (typeof DEMAND_SOURCE)[number];

@Entity('cpm_demand_plans')
@Index('IDX_cpm_demand_org_sku', ['organization_id', 'sku'])
@Index('IDX_cpm_demand_date_range', ['organization_id', 'promised_date'])
export class CPMDemandPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column('uuid')
  item_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 300 })
  item_name: string;

  @Column({ type: 'varchar', length: 50, default: 'planned' })
  status: DemandPlanStatus;

  @Column({ type: 'varchar', length: 50 })
  source: DemandSource;

  @Column({ nullable: true })
  source_reference_id: string | null;

  @Column()
  promised_date: Date;

  @Column()
  quantity: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, default: 0 })
  unit_price: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  extended_price: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  customer_id: string | null;

  @Column({ length: 200, nullable: true })
  customer_name: string | null;

  @Column({ nullable: true })
  sales_order_id: string | null;

  @Column({ nullable: true })
  po_id: string | null;

  @Column({ nullable: true })
  rfq_id: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  confidence: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  fill_rate_target: number;

  @Column({ type: 'json', nullable: true })
  attributes: Record<string, any> | null;

  @Column({ length: 1000, nullable: true })
  notes: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  commitment_status: number;

  @Column({ nullable: true })
  committed_at: Date | null;

  @Column({ nullable: true })
  released_at: Date | null;

  @Column({ nullable: true })
  shipped_at: Date | null;

  @Column({ nullable: true })
  delivered_at: Date | null;

  @Column()
  created_by: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}