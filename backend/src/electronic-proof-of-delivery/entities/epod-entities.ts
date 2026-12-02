import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type EpodDeliveryStatus =
  | 'scheduled'
  | 'out_for_delivery'
  | 'arrived'
  | 'delivered'
  | 'failed'
  | 'exception'
  | 'closed';
export type EpodExceptionType =
  | 'damaged'
  | 'shortage'
  | 'refused'
  | 'weather'
  | 'access_denied'
  | 'address_not_found'
  | 'vehicle_breakdown'
  | 'other';
export type EpodPhotoPurpose =
  | 'proof_of_delivery'
  | 'damage_evidence'
  | 'shortage_evidence'
  | 'location_proof'
  | 'signature_sheet'
  | 'other';

/**
 * An electronic proof of delivery record for a shipment / order drop.
 */
@Entity('epod_delivery')
@Index('IDX_epod_delivery_org_status', ['organization_id', 'status'])
@Index('IDX_epod_delivery_org_created', ['organization_id', 'created_at'])
@Index('UQ_epod_delivery_code', ['organization_id', 'delivery_code'], {
  unique: true,
})
export class EpodDelivery {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 40 })
  delivery_code: string;

  @Column({ length: 100, nullable: true })
  shipment_reference: string | null;

  @Column({ length: 100, nullable: true })
  order_reference: string | null;

  @Column({ length: 20, default: 'scheduled' })
  status: EpodDeliveryStatus;

  @Column({ type: 'text', default: '' })
  delivery_address: string;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  expected_lat: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  expected_lng: number | null;

  @Column({ type: 'int', default: 100 })
  geofence_tolerance_meters: number;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  recorded_lat: number | null;

  @Column({ type: 'decimal', precision: 10, scale: 6, nullable: true })
  recorded_lng: number | null;

  @Column({ type: 'boolean', default: false })
  geofence_verified: boolean;

  @Column({ type: 'int', nullable: true })
  geofence_distance_meters: number | null;

  @Column({ type: Date, nullable: true })
  scheduled_at: Date | null;

  @Column({ type: Date, nullable: true })
  out_for_delivery_at: Date | null;

  @Column({ type: Date, nullable: true })
  arrived_at: Date | null;

  @Column({ type: Date, nullable: true })
  delivered_at: Date | null;

  @Column({ type: Date, nullable: true })
  failed_at: Date | null;

  @Column({ type: 'simple-json', default: '[]' })
  exception_types: EpodExceptionType[];

  @Column({ type: 'text', default: '' })
  exception_notes: string;

  @Column({ type: 'text', default: '' })
  recipient_name: string;

  @Column({ type: 'text', default: '' })
  recipient_signature: string;

  @Column({ type: 'text', default: '' })
  signature_captured_at: string;

  @Column({ type: 'simple-json', default: '[]' })
  photo_ids: string[];

  @Column({ type: 'text', default: '' })
  driver_name: string;

  @Column({ type: 'text', default: '' })
  vehicle_id: string;

  @Column({ type: 'text', default: '' })
  notes: string;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @Column({ default: 1 })
  version: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Photos captured during a delivery (proof of delivery, damage, etc.).
 */
@Entity('epod_photo')
@Index('IDX_epod_photo_org_delivery', ['organization_id', 'delivery_id'])
@Index('IDX_epod_photo_delivery', ['delivery_id'])
export class EpodPhoto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  delivery_id: string;

  @Column({ length: 40 })
  purpose: EpodPhotoPurpose;

  @Column({ type: 'text', default: '' })
  file_url: string;

  @Column({ type: 'text', default: '' })
  file_name: string;

  @Column({ type: 'int', default: 0 })
  file_size_bytes: number;

  @Column({ type: 'text', default: '' })
  mime_type: string;

  @Column({ type: 'text', default: '' })
  caption: string;

  @Column({ type: Date, nullable: true })
  captured_at: Date | null;

  @Column('uuid', { nullable: true })
  captured_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Delivery exceptions recorded against a delivery.
 */
@Entity('epod_exception')
@Index('IDX_epod_exception_org_delivery', ['organization_id', 'delivery_id'])
@Index('IDX_epod_exception_org_type', ['organization_id', 'exception_type'])
export class EpodException {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  delivery_id: string;

  @Column({ length: 30 })
  exception_type: EpodExceptionType;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'text', default: '' })
  resolution: string;

  @Column({ type: 'boolean', default: false })
  resolved: boolean;

  @Column({ type: Date, nullable: true })
  resolved_at: Date | null;

  @Column('uuid', { nullable: true })
  resolved_by: string | null;

  @Column('uuid', { nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

/**
 * Generated proof-of-delivery documents (PDF) associated with a delivery.
 */
@Entity('epod_document')
@Index('IDX_epod_document_org_delivery', ['organization_id', 'delivery_id'])
@Index('UQ_epod_document_delivery', ['delivery_id'], { unique: true })
export class EpodDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column()
  delivery_id: string;

  @Column({ length: 40 })
  document_code: string;

  @Column({ type: 'text', default: '' })
  file_url: string;

  @Column({ type: 'text', default: '' })
  file_name: string;

  @Column({ type: 'int', default: 0 })
  file_size_bytes: number;

  @Column({ type: 'text', default: '' })
  mime_type: string;

  @Column({ type: 'text', default: '' })
  checksum_sha256: string;

  @Column({ type: Date, nullable: true })
  generated_at: Date | null;

  @Column('uuid', { nullable: true })
  generated_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
