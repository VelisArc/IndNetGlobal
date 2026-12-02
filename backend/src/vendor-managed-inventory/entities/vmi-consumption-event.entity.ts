import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const VMI_CONSUMPTION_SOURCES = [
  'production_issue',
  'sales_order',
  'manual',
  'adjustment',
] as const;
export type VmiConsumptionSource = (typeof VMI_CONSUMPTION_SOURCES)[number];

/** Immutable draw against a VMI pool. Consumption drives ownership and settlement. */
@Entity('vmi_consumption_events')
@Check(
  'CHK_vmi_consumption_source',
  "source_type IN ('production_issue','sales_order','manual','adjustment')",
)
@Check('CHK_vmi_consumption_quantity', 'quantity > 0 AND unit_cost >= 0')
@Index('UQ_vmi_consumption_number', ['organization_id', 'event_number'], {
  unique: true,
})
@Index('IDX_vmi_consumption_pool_date', ['organization_id', 'pool_id', 'consumed_on'])
@Index('IDX_vmi_consumption_settlement', ['organization_id', 'settlement_id'])
export class VmiConsumptionEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  event_number: string;

  @Column('uuid')
  agreement_id: string;

  @Column('uuid')
  pool_id: string;

  @Column({ length: 120 })
  product_sku: string;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  unit_cost: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  line_cost: number;

  @Column({ type: 'varchar', length: 24, default: 'manual' })
  source_type: VmiConsumptionSource;

  @Column({ length: 160, default: '' })
  source_reference: string;

  @Column({ type: Date })
  consumed_on: string;

  @Column({ type: 'boolean', default: false })
  settled: boolean;

  @Column('uuid', { nullable: true })
  settlement_id: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;
}
