import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const INVENTORY_POLICY_TYPE = [
  'min_max',
  'reorder_point',
  'eoq',
  'periodic_review',
  'continuous_review',
  'jit',
] as const;
export type InventoryPolicyType = (typeof INVENTORY_POLICY_TYPE)[number];

export const SAFETY_STOCK_METHOD = [
  'fixed',
  'percentage_of_demand',
  'service_level',
  'demand_variability',
  'lead_time_variability',
  'combined',
] as const;
export type SafetyStockMethod = (typeof SAFETY_STOCK_METHOD)[number];

export const REORDER_STATUS = [
  'draft',
  'recommended',
  'approved',
  'ordered',
  'received',
  'cancelled',
] as const;
export type ReorderStatus = (typeof REORDER_STATUS)[number];

export interface DemandForecast {
  period: string;
  forecast_demand: number;
  confidence_lower: number;
  confidence_upper: number;
  actual_demand?: number;
}

export interface InventoryPolicy {
  sku: string;
  location_id: string;
  policy_type: InventoryPolicyType;
  safety_stock_method: SafetyStockMethod;
  safety_stock_qty: number;
  reorder_point: number;
  reorder_quantity: number;
  max_stock_qty: number;
  review_period_days: number;
  lead_time_days: number;
  service_level: number;
  last_calculated: string;
  next_review_due: string;
}

export interface ReorderRecommendationInput {
  sku: string;
  location_id: string;
  current_stock: number;
  reorder_point: number;
  recommended_qty: number;
  estimated_cost: number;
  priority: 'low' | 'medium' | 'high' | 'critical';
  reason: string;
  supplier_id?: string;
  supplier_name?: string;
  lead_time_days: number;
}

@Entity('inv_optimization_policies')
@Check(
  'CHK_inv_policy_type',
  "policy_type IN ('min_max','reorder_point','eoq','periodic_review','continuous_review','jit')",
)
@Check(
  'CHK_inv_safety_method',
  "safety_stock_method IN ('fixed','percentage_of_demand','service_level','demand_variability','lead_time_variability','combined')",
)
@Index('UQ_inv_policy_org_sku_loc', ['organization_id', 'sku', 'location_id'], { unique: true })
@Index('IDX_inv_policy_org_status', ['organization_id', 'sku'])
export class InventoryOptimizationPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ type: 'uuid', nullable: true })
  location_id: string | null;

  @Column({ length: 100, default: '' })
  location_code: string;

  @Column({ type: 'varchar', length: 30, default: 'reorder_point' })
  policy_type: InventoryPolicyType;

  @Column({ type: 'varchar', length: 40, default: 'service_level' })
  safety_stock_method: SafetyStockMethod;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  safety_stock_qty: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  reorder_point: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  reorder_quantity: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  max_stock_qty: number;

  @Column({ type: 'int', default: 30 })
  review_period_days: number;

  @Column({ type: 'int', default: 7 })
  lead_time_days: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 95 })
  service_level: number;

  @Column({ type: 'simple-json', default: '[]' })
  demand_forecast: DemandForecast[];

  @Column({ nullable: true })
  last_calculated: Date | null;

  @Column({ nullable: true })
  next_review_due: Date | null;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inv_reorder_recommendations')
@Check(
  'CHK_inv_reorder_status',
  "status IN ('draft','recommended','approved','ordered','received','cancelled')",
)
@Check(
  'CHK_inv_reorder_priority',
  "priority IN ('low','medium','high','critical')",
)
@Index('UQ_inv_reorder_org_number', ['organization_id', 'reorder_number'], { unique: true })
@Index('IDX_inv_reorder_org_status', ['organization_id', 'status', 'created_at'])
@Index('IDX_inv_reorder_org_priority', ['organization_id', 'priority'])
export class ReorderRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  reorder_number: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ type: 'uuid', nullable: true })
  location_id: string | null;

  @Column({ length: 100, default: '' })
  location_code: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  current_stock: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  reorder_point: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  recommended_qty: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  estimated_cost: number;

  @Column({ length: 20, default: 'medium' })
  priority: string;

  @Column({ type: 'text', default: '' })
  reason: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string | null;

  @Column({ length: 160, default: '' })
  supplier_name: string;

  @Column({ type: 'int', default: 7 })
  lead_time_days: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: ReorderStatus;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string | null;

  @Column({ nullable: true })
  approved_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  ordered_by: string | null;

  @Column({ nullable: true })
  ordered_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inv_stockout_risk')
@Index('IDX_inv_stockout_org_sku', ['organization_id', 'sku'])
@Index('IDX_inv_stockout_org_date', ['organization_id', 'estimated_stockout_date'])
export class StockoutRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ type: 'uuid', nullable: true })
  location_id: string | null;

  @Column({ length: 100, default: '' })
  location_code: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  current_stock: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  daily_demand_rate: number;

  @Column({ nullable: true })
  estimated_stockout_date: Date | null;

  @Column({ type: 'int', default: 0 })
  days_until_stockout: number;

  @Column({ length: 20, default: 'low' })
  risk_level: string;

  @Column({ type: 'text', default: '' })
  recommended_action: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('inv_eoq_calculation')
@Index('UQ_inv_eoq_org_sku_loc', ['organization_id', 'sku', 'location_id'], { unique: true })
export class EoqCalculation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 100 })
  sku: string;

  @Column({ type: 'uuid', nullable: true })
  location_id: string | null;

  @Column({ length: 100, default: '' })
  location_code: string;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  annual_demand: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  ordering_cost: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  holding_cost_per_unit: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  eoq_quantity: number;

  @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
  total_annual_cost: number;

  @Column({ type: 'int', default: 0 })
  number_of_orders_per_year: number;

  @Column({ type: 'int', default: 0 })
  time_between_orders_days: number;

  @Column({ nullable: true })
  last_calculated: Date | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
