import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('reorder_points')
@Index('IDX_reorder_point_org_item', ['organization_id', 'item_id'])
@Index('IDX_reorder_point_org_active', ['organization_id', 'is_active'])
export class ReorderPoint {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 200 })
  item_id: string;

  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 })
  min_quantity: number;

  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 })
  max_quantity: number;

  @Column({ type: 'numeric', precision: 14, scale: 4, default: 0 })
  reorder_quantity: number;

  @Column({ type: 'int', default: 7 })
  lead_time_days: number;

  @Column({ length: 100, nullable: true })
  preferred_supplier_id: string | null;

  @Column({ default: true })
  is_active: boolean;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  seasonality_adjustment: number;

  @Column({ type: 'int', default: 3 })
  demand_forecast_months: number;

  @Column({ length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('auto_purchase_orders')
@Index('UQ_auto_po_number', ['organization_id', 'po_number'], { unique: true })
@Index('IDX_auto_po_org_status', ['organization_id', 'status'])
@Index('IDX_auto_po_org_created', ['organization_id', 'created_at'])
export class AutoPurchaseOrder {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 40 })
  po_number: string;

  @Column({ length: 20, default: 'pending' })
  status: string;

  @Column({ length: 100, nullable: true })
  supplier_id: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  line_items: Array<{
    item_id: string;
    sku: string;
    name: string;
    quantity: number;
    unit_cost: number;
    total_cost: number;
  }>;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  total_amount: number;

  @Column({ length: 10, default: 'INR' })
  currency: string;

  @Column({ nullable: true })
  notes: string | null;

  @Column({ length: 36, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('supplier_rankings')
@Index('UQ_supplier_ranking_org_supplier', ['organization_id', 'supplier_id'], { unique: true })
@Index('IDX_supplier_ranking_org_ranking', ['organization_id', 'ranking'])
export class SupplierRanking {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 36 })
  organization_id: string;

  @Column({ length: 100 })
  supplier_id: string;

  @Column({ length: 20, default: 'approved' })
  ranking: string;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  quality_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  delivery_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  price_score: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 0 })
  composite_score: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}