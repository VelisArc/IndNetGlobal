import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const INBOUND_LANDED_COST_TYPES = [
  'freight',
  'customs_duty',
  'insurance',
  'handling',
  'packaging',
  'inspection',
  'other',
] as const;
export type InboundLandedCostType = (typeof INBOUND_LANDED_COST_TYPES)[number];

/**
 * Landed cost charges allocated against an accepted inbound receipt;
 * Each charge increases the receipt's landed_cost_per_unit and updates the
 * inventory item's moving-average cost proportionally;
 */
@Entity('inventory_inbound_landed_costs')
@Check('CHK_inbound_landed_cost_amount', 'amount > 0')
@Check(
  'CHK_inbound_landed_cost_type',
  "cost_type IN ('freight','customs_duty','insurance','handling','packaging','inspection','other')",
)
@Index('UQ_inbound_landed_cost_request', ['organization_id', 'client_request_id'], {
  unique: true,
})
@Index('IDX_inbound_landed_cost_plan', ['organization_id', 'plan_id', 'created_at'])
@Index('IDX_inbound_landed_cost_receipt', ['organization_id', 'receipt_id'])
export class InboundLandedCost {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') plan_id: string;
  @Column('uuid') receipt_id: string;
  @Column('uuid', { nullable: true }) purchase_order_id: string | null;
  @Column('uuid', { nullable: true }) invoice_id: string | null;
  @Column({ type: 'varchar', length: 30 }) cost_type: InboundLandedCostType;
  @Column({ length: 300 }) description: string;
  @Column('decimal', { precision: 15, scale: 2 }) amount: number;
  @Column({ length: 10, default: 'INR' }) currency: string;
  @Column('decimal', { precision: 15, scale: 4 }) allocated_unit_cost: number;
  @Column({ default: true }) applied_to_inventory: boolean;
  @Column('uuid') created_by: string;
  @Column({ length: 200 }) creator_name: string;
  @Column('uuid') client_request_id: string;
  @Column({ length: 64 }) request_fingerprint: string;
  @CreateDateColumn() created_at: Date;
}

