import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const LOT_MOVEMENT_TYPES = [
  'receive',
  'adjust_in',
  'adjust_out',
  'consume',
  'transfer',
  'quarantine',
  'release',
  'block',
  'recall',
] as const;
export type LotMovementType = (typeof LOT_MOVEMENT_TYPES)[number];

/** Append-only lot ledger with a signed delta and a replayable balance snapshot. */
@Entity('lot_movements')
@Check(
  'CHK_lot_movement_type',
  "movement_type IN ('receive','adjust_in','adjust_out','consume','transfer','quarantine','release','block','recall')",
)
@Check('CHK_lot_movement_balance', 'balance_after >= 0')
@Index('UQ_lot_movement_number', ['organization_id', 'movement_number'], { unique: true })
@Index('IDX_lot_movement_lot', ['organization_id', 'lot_id', 'created_at'])
export class LotMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  movement_number: string;

  @Column('uuid')
  lot_id: string;

  @Column({ type: 'varchar', length: 20 })
  movement_type: LotMovementType;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  quantity_delta: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  balance_after: number;

  @Column({ length: 120, default: '' })
  from_site: string;

  @Column({ length: 120, default: '' })
  to_site: string;

  @Column({ length: 40, default: '' })
  reference_type: string;

  @Column('uuid', { nullable: true })
  reference_id: string | null;

  @Column({ type: 'text', default: '' })
  note: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
