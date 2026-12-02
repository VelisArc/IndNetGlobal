import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const MOVEMENT_KINDS = ['capitalized', 'revaluation', 'transfer', 'disposal', 'impairment', 'write_off'] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

/**
 * An event in an asset's life that is not a periodic charge.
 *
 * Capitalisation, revaluation, custodian transfer, impairment and disposal all
 * change the register, and the register alone must not be the only record — the
 * movement ledger keeps the before/after amounts and the actor.
 */
@Entity('asset_movements')
@Index('IDX_asset_movement_asset', ['organization_id', 'asset_id', 'created_at'])
@Index('IDX_asset_movement_org', ['organization_id', 'kind'])
export class AssetMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 64 })
  @Index()
  organization_id: string;

  @Column({ length: 64 })
  asset_id: string;

  @Column({ length: 60 })
  asset_code: string;

  @Column({ type: 'varchar', length: 40 })
  kind: MovementKind;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount_before: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amount_after: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  book_before: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  book_after: number;

  @Column({ length: 250, default: '' })
  detail: string;

  @Column({ length: 64, nullable: true })
  linked_reference: string | null;

  @Column({ length: 64, nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}