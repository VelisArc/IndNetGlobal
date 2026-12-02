import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const STOCKTAKE_STATUSES = [
  'counting',
  'submitted',
  'applied',
  'rejected',
  'cancelled',
] as const;
export type StocktakeStatus = (typeof STOCKTAKE_STATUSES)[number];

@Entity('inventory_stocktakes')
@Index('IDX_stocktakes_workspace_status', [
  'organization_id',
  'status',
  'created_at',
])
export class Stocktake {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') warehouse_id: string;
  @Column({ length: 300 }) warehouse_name: string;
  @Column({ length: 200 }) title: string;
  @Column({ type: 'text', default: '' }) notes: string;
  @Column({ type: 'varchar', length: 20, default: 'counting' }) status: StocktakeStatus;
  @Column('uuid') created_by: string;
  @Column('uuid', { nullable: true }) submitted_by: string;
  @Column({ nullable: true }) submitted_at: Date;
  @Column('uuid', { nullable: true }) reviewed_by: string;
  @Column({ nullable: true }) reviewed_at: Date;
  @Column({ type: 'text', nullable: true }) review_notes: string;
  @Column('uuid', { nullable: true }) adjustment_id: string;
  @Column({ default: 1 }) version: number;
  @CreateDateColumn() created_at: Date;
  @UpdateDateColumn() updated_at: Date;
}

@Entity('inventory_stocktake_lines')
@Index('UQ_stocktake_item', ['stocktake_id', 'item_id'], { unique: true })
@Index('IDX_stocktake_lines_workspace', ['organization_id', 'stocktake_id'])
export class StocktakeLine {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') stocktake_id: string;
  @Column('uuid') item_id: string;
  @Column({ length: 100 }) sku: string;
  @Column({ length: 300 }) name: string;
  @Column({ length: 50, nullable: true }) unit: string;
  @Column('decimal', { precision: 12, scale: 4 }) baseline_quantity: number;
  @Column() baseline_version: number;
  @Column('decimal', { precision: 12, scale: 4, nullable: true })
  counted_quantity: number;
  @Column('uuid', { nullable: true }) counted_by: string;
  @Column({ nullable: true }) counted_at: Date;
  @Column({ type: 'text', default: '' }) notes: string;
}

@Entity('inventory_stocktake_events')
@Index('IDX_stocktake_events_timeline', [
  'organization_id',
  'stocktake_id',
  'created_at',
])
export class StocktakeEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column() organization_id: string;
  @Column('uuid') stocktake_id: string;
  @Column('uuid') actor_id: string;
  @Column({ length: 200 }) actor_name: string;
  @Column({ length: 30 }) kind: string;
  @Column({ type: 'text' }) message: string;
  @Column({ type: 'simple-json', nullable: true }) metadata: Record<
    string,
    unknown
  >;
  @CreateDateColumn() created_at: Date;
}
