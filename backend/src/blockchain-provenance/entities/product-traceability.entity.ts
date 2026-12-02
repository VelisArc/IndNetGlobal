import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const TRACEABILITY_EVENT_TYPES = [
  'manufactured',
  'quality_inspected',
  'packaged',
  'shipped',
  'in_transit',
  'cleared_customs',
  'delivered',
  'received',
  'installed',
  'maintained',
  'returned',
  'recycled',
  'disposed',
  'ownership_transferred',
] as const;
export type TraceabilityEventType = (typeof TRACEABILITY_EVENT_TYPES)[number];

export interface TraceabilityLocation {
  warehouse_id?: string | null;
  facility_name?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface TraceabilityActor {
  actor_id?: string | null;
  actor_name?: string | null;
  actor_type?: string | null;
  organization_id?: string | null;
  organization_name?: string | null;
}

export interface TraceabilityEvidence {
  document_id?: string | null;
  document_type?: string | null;
  document_url?: string | null;
  description?: string | null;
}

export interface TraceabilityEvent {
  event_type: TraceabilityEventType;
  event_timestamp: string;
  location: TraceabilityLocation;
  actor: TraceabilityActor;
  evidence: TraceabilityEvidence[];
  notes?: string;
  transaction_hash?: string | null;
  block_number?: number | null;
}

@Entity('product_traceability')
@Check(
  'CHK_product_traceability_event_type',
  "event_type IN ('manufactured','quality_inspected','packaged','shipped','in_transit','cleared_customs','delivered','received','installed','maintained','returned','recycled','disposed','ownership_transferred')",
)
@Index('UQ_product_traceability_product', ['organization_id', 'product_id'], {
  unique: true,
})
@Index('IDX_product_traceability_org_product', ['organization_id', 'product_id'])
@Index('IDX_product_traceability_org_updated', [
  'organization_id',
  'updated_at',
])
export class ProductTraceability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  product_id: string;

  @Column({ length: 200, nullable: true })
  serial_number: string | null;

  @Column({ length: 200, nullable: true })
  batch_number: string | null;

  @Column({ length: 200, nullable: true })
  sku: string | null;

  @Column({ type: 'simple-json', default: '[]' })
  events: TraceabilityEvent[];

  @Column({ type: 'simple-json', default: '{}' })
  current_location: TraceabilityLocation;

  @Column({ length: 40, nullable: true })
  current_status: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  ownership_chain: Record<string, unknown>[];

  @Column({ default: 0 })
  event_count: number;

  @Column({ nullable: true })
  last_event_at: Date | null;

  @Column({ nullable: true })
  last_transaction_hash: string | null;

  @Column({ nullable: true })
  last_block_number: number | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
