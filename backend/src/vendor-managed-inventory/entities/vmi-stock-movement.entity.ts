import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const VMI_MOVEMENT_TYPES = [
  'stock_in',
  'consumption',
  'adjustment',
  'ownership_transfer',
  'return',
] as const;
export type VmiMovementType = (typeof VMI_MOVEMENT_TYPES)[number];

/** Append-only ledger of every quantity change to a VMI pool. */
@Entity('vmi_stock_movements')
@Check(
  'CHK_vmi_movement_type',
  "movement_type IN ('stock_in','consumption','adjustment','ownership_transfer','return')",
)
@Index('UQ_vmi_movement_number', ['organization_id', 'movement_number'], {
  unique: true,
})
@Index('IDX_vmi_movement_pool', ['organization_id', 'pool_id', 'created_at'])
export class VmiStockMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  movement_number: string;

  @Column('uuid')
  agreement_id: string;

  @Column('uuid')
  pool_id: string;

  @Column({ type: 'varchar', length: 24 })
  movement_type: VmiMovementType;

  /** Signed: positive increases stock, negative decreases it. */
  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  balance_after: number;

  @Column({ length: 160, default: '' })
  reference: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
