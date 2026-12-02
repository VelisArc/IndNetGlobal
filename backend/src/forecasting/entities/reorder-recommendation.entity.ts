import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const RECOMMENDATION_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'expired',
  'converted',
] as const;
export type RecommendationStatus = (typeof RECOMMENDATION_STATUSES)[number];

/**
 * A concrete reorder proposal derived from a forecast. Accepting one converts
 * it into a real purchase order through the documented procurement endpoint,
 * and the resulting PO id is recorded for full traceability;
 */
@Entity('reorder_recommendations')
@Check(
  'CHK_reorder_recommendation_status',
  "status IN ('pending','accepted','rejected','expired','converted')",
)
@Index('UQ_reorder_recommendation_number', ['organization_id', 'recommendation_number'], {
  unique: true,
})
@Index('IDX_reorder_recommendations_org_status', [
  'organization_id',
  'status',
  'created_at',
])
export class ReorderRecommendation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 60 })
  recommendation_number: string;

  @Column('uuid', { nullable: true })
  forecast_id: string | null;

  @Column('uuid')
  item_id: string;

  @Column('uuid', { nullable: true })
  warehouse_id: string | null;

  @Column({ length: 100 })
  sku: string;

  @Column({ length: 300, default: '' })
  item_name: string;

  @Column('uuid', { nullable: true })
  supplier_id: string | null;

  @Column({ length: 300, default: '' })
  supplier_name: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: RecommendationStatus;

  /** Requested needed-by date. */
  @Column({ type: Date, nullable: true })
  needed_by: string | null;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  suggested_quantity: number;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  reorder_point: number;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  safety_stock: number;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  cycle_stock: number;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  economic_order_quantity: number;

  @Column('decimal', { precision: 12, scale: 2, default: 0 })
  unit_cost: number;

  @Column('decimal', { precision: 16, scale: 2, default: 0 })
  estimated_cost: number;

  @Column('decimal', { precision: 14, scale: 4, default: 0 })
  projected_stock: number;

  @Column('decimal', { precision: 14, scale: 4, nullable: true })
  cover_periods: number | null;

  @Column({ type: 'varchar', length: 20, default: 'medium' })
  priority: 'low' | 'medium' | 'high' | 'critical';

  @Column({ default: 0 })
  confidence: number;

  /** Model accuracy (MAPE %) at generation time, when backtested. */
  @Column({ nullable: true })
  mape: number | null;

  @Column({ length: 20, default: 'INR' })
  currency: string;

  @Column('simple-json', { default: '[]' })
  adjustments: string[];

  @Column({ type: 'text', default: '' })
  rationale: string;

  @Column('uuid', { nullable: true })
  converted_po_id: string | null;

  @Column({ length: 100, nullable: true })
  converted_po_number: string | null;

  @Column('uuid', { nullable: true })
  decided_by: string | null;

  @Column({ length: 200, default: '' })
  decided_by_name: string;

  @Column({ nullable: true })
  decided_at: Date | null;

  @Column({ length: 300, default: '' })
  decision_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
