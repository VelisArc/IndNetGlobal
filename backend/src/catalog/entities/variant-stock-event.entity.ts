import { Check, Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type VariantStockEventType = 'opening' | 'adjustment' | 'reservation' | 'release' | 'reconciliation' | 'return';

/** Append-only history. Sequence numbers are allocated while holding the product lock. */
@Entity('catalog_variant_stock_events')
@Check('CK_variant_stock_event_balance', 'quantity_before >= 0 AND quantity_after >= 0 AND quantity_change = quantity_after - quantity_before AND sequence > 0')
@Check('CK_variant_stock_event_type', "type IN ('opening','adjustment','reservation','release','reconciliation','return')")
@Index('UQ_variant_stock_event_sequence', ['variant_id', 'sequence'], { unique: true })
@Index('IDX_variant_stock_events_lookup', ['organization_id', 'product_id', 'variant_id', 'sequence'])
export class VariantStockEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column() product_id: string;
  @Column() variant_id: string;
  @Column('int') sequence: number;
  @Column({ length: 20 }) type: VariantStockEventType;
  @Column('int') quantity_before: number;
  @Column('int') quantity_after: number;
  @Column('int') quantity_change: number;
  @Column({ nullable: true }) order_id: string | null;
  @Column({ nullable: true }) actor_user_id: string | null;
  @Column({ type: 'varchar', length: 500, nullable: true }) reason: string | null;
  @CreateDateColumn() created_at: Date;
}
