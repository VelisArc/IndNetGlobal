import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ProvenanceRecord } from './provenance-record.entity';

export enum ProvenanceEventType {
  CREATED = 'created',
  MANUFACTURED = 'manufactured',
  PROCESSED = 'processed',
  ASSEMBLED = 'assembled',
  PACKAGED = 'packaged',
  LABELED = 'labeled',
  QUALITY_CHECK = 'quality_check',
  CERTIFIED = 'certified',
  TESTED = 'tested',
  INSPECTED = 'inspected',
  SHIPPED = 'shipped',
  RECEIVED = 'received',
  TRANSFERRED = 'transferred',
  SOLD = 'sold',
  CONSUMED = 'consumed',
  TRANSFORMED = 'transformed',
  SPLIT = 'split',
  MERGED = 'merged',
  RECALLED = 'recalled',
  QUARANTINED = 'quarantined',
  RELEASED = 'released',
  EXPIRED = 'expired',
  DISPOSED = 'disposed',
  RETURNED = 'returned',
  REWORKED = 'reworked',
  CUSTOM = 'custom',
}

export enum ProvenanceEventStatus {
  PENDING = 'pending',
  CONFIRMED = 'confirmed',
  REJECTED = 'rejected',
  DISPUTED = 'disputed',
}

@Entity('provenance_events')
@Index(['organization_id', 'event_type'])
@Index(['record_id', 'created_at'])
@Index(['actor_organization_id', 'created_at'])
@Index(['blockchain_tx_hash'])
@Index(['created_at'])
export class ProvenanceEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  @Index()
  record_id: string;

  @ManyToOne(() => ProvenanceRecord, (record) => record.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'record_id' })
  record: ProvenanceRecord;

  @Column({ type: 'simple-enum', enum: ProvenanceEventType })
  @Index()
  event_type: ProvenanceEventType;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ProvenanceEventStatus, default: ProvenanceEventStatus.CONFIRMED })
  @Index()
  status: ProvenanceEventStatus;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  actor_user_id: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_user_id' })
  actorUser: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  actor_organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'actor_organization_id' })
  actorOrganization: Organization;

  @Column({ type: 'simple-json', nullable: true })
  location: {
    type: 'facility' | 'warehouse' | 'transit' | 'coordinates';
    facility_id?: string;
    facility_name?: string;
    address?: string;
    coordinates?: { lat: number; lng: number };
    gps_accuracy_m?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  quantity_change: {
    previous_quantity: number;
    new_quantity: number;
    unit: string;
    reason?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  quality_data: {
    test_results?: Array<{
      test_name: string;
      result: string;
      standard: string;
      passed: boolean;
    }>;
    grade?: string;
    inspector?: string;
    certificate_url?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  environmental_data: {
    temperature_c?: number;
    humidity_percent?: number;
    pressure_hpa?: number;
    light_lux?: number;
    vibration_g?: number;
    gps_coordinates?: { lat: number; lng: number };
    sensor_readings?: Record<string, number>;
  };

  @Column({ type: 'simple-json', nullable: true })
  documents: Array<{
    type: string;
    name: string;
    url: string;
    hash?: string;
    mime_type?: string;
    size_bytes?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  participants: Array<{
    organization_id: string;
    organization_name: string;
    role: 'sender' | 'receiver' | 'witness' | 'auditor' | 'regulator' | 'carrier';
    contact_person?: string;
    contact_email?: string;
    signature?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  blockchain: {
    network: string;
    tx_hash?: string;
    block_number?: number;
    block_timestamp?: string;
    gas_used?: number;
    gas_price?: string;
    contract_address?: string;
    method?: string;
    event_signature?: string;
    log_index?: number;
    confirmed: boolean;
    confirmations?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  ipfs: {
    cid?: string;
    gateway_url?: string;
    data_hash?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  signatures: Array<{
    signer_id: string;
    signer_name: string;
    signer_role: string;
    signature: string;
    algorithm: string;
    timestamp: string;
    certificate_url?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  verification: {
    verified_by?: string;
    verified_at?: string;
    verification_method?: 'manual' | 'automated' | 'oracle' | 'multi_sig' | 'zk_proof';
    verification_result?: 'valid' | 'invalid' | 'pending';
    verification_details?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @CreateDateColumn()
  created_at: Date;
}