import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';

export enum TraceEventType {
  PRODUCT_CREATED = 'product_created',
  RAW_MATERIAL_SOURCED = 'raw_material_sourced',
  MANUFACTURING_STARTED = 'manufacturing_started',
  MANUFACTURING_COMPLETED = 'manufacturing_completed',
  QUALITY_INSPECTION = 'quality_inspection',
  CERTIFICATION_ISSUED = 'certification_issued',
  PACKAGED = 'packaged',
  SHIPPED = 'shipped',
  IN_TRANSIT = 'in_transit',
  CUSTOMS_CLEARED = 'customs_cleared',
  DELIVERED = 'delivered',
  RECEIVED = 'received',
  STORED = 'stored',
  TRANSFORMED = 'transformed',
  CONSUMED = 'consumed',
  RECYCLED = 'recycled',
  DISPOSED = 'disposed',
  OWNERSHIP_TRANSFERRED = 'ownership_transferred',
  CUSTODY_CHANGED = 'custody_changed',
  TEMPERATURE_EXCURSION = 'temperature_excursion',
  HUMIDITY_EXCURSION = 'humidity_excursion',
  SHOCK_DETECTED = 'shock_detected',
  TAMPER_DETECTED = 'tamper_detected',
}

export enum TraceStatus {
  RECORDED = 'recorded',
  VERIFIED = 'verified',
  DISPUTED = 'disputed',
  REVOKED = 'revoked',
}

@Entity('blockchain_traces')
@Index(['trace_id'], { unique: true })
@Index(['organization_id', 'created_at'])
@Index(['product_id', 'event_type'])
@Index(['batch_id', 'event_type'])
@Index(['blockchain_tx_hash'], { unique: true, where: '"blockchain_tx_hash" IS NOT NULL' })
export class TraceEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100, unique: true })
  trace_id: string; // Human-readable trace ID

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  product_id: string;

  @Column({ type: 'uuid', nullable: true })
  batch_id: string;

  @Column({ type: 'uuid', nullable: true })
  shipment_id: string;

  @Column({ type: 'uuid', nullable: true })
  purchase_order_id: string;

  @Column({
    type: 'enum',
    enum: TraceEventType,
  })
  event_type: TraceEventType;

  @Column({ length: 200 })
  event_title: string;

  @Column('text', { nullable: true })
  event_description: string;

  @Column({ type: 'jsonb' })
  event_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  location: {
    latitude: number;
    longitude: number;
    address: string;
    facility_name: string;
    facility_type: 'factory' | 'warehouse' | 'port' | 'customs' | 'retail' | 'other';
  };

  @Column({ type: 'jsonb', nullable: true })
  environmental_conditions: {
    temperature_celsius?: number;
    humidity_percent?: number;
    pressure_hpa?: number;
    light_exposure_lux?: number;
    shock_g?: number;
    tilt_degrees?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  participants: Array<{
    role: 'manufacturer' | 'supplier' | 'transporter' | 'customs' | 'inspector' | 'receiver' | 'owner';
    organization_id: string;
    organization_name: string;
    user_id?: string;
    user_name?: string;
    signature?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  documents: Array<{
    type: 'certificate' | 'inspection_report' | 'bill_of_lading' | 'customs_declaration' | 'quality_report' | 'other';
    document_id: string;
    name: string;
    hash: string; // IPFS or content hash
    url?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  measurements: Array<{
    parameter: string;
    value: number;
    unit: string;
    method: string;
    specification_min?: number;
    specification_max?: number;
    passed: boolean;
  }>;

  @Column({
    type: 'enum',
    enum: TraceStatus,
    default: TraceStatus.RECORDED,
  })
  status: TraceStatus;

  @Column({ nullable: true })
  blockchain_tx_hash: string;

  @Column({ nullable: true })
  blockchain_block_number: number;

  @Column({ nullable: true })
  blockchain_network: string; // 'ethereum', 'polygon', 'hyperledger', 'custom'

  @Column({ nullable: true })
  blockchain_contract_address: string;

  @Column({ type: 'jsonb', nullable: true })
  blockchain_metadata: {
    gas_used?: number;
    gas_price?: string;
    nonce?: number;
    from_address?: string;
    to_address?: string;
    token_id?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  ipfs_cids: string[]; // Content identifiers for off-chain data

  @Column({ nullable: true })
  previous_trace_id: string; // Link to previous trace in chain

  @Column({ default: 0 })
  verification_count: number;

  @Column({ nullable: true })
  last_verified_at: Date;

  @Column({ nullable: true })
  disputed_at: Date;

  @Column({ nullable: true })
  dispute_reason: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}