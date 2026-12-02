import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Product } from '../../catalog/entities/product.entity';
import { ProvenanceEvent } from './provenance-event.entity';

export enum ProvenanceRecordType {
  PRODUCT = 'product',
  BATCH = 'batch',
  LOT = 'lot',
  SERIAL = 'serial',
  CONTAINER = 'container',
  SHIPMENT = 'shipment',
  DOCUMENT = 'document',
  CERTIFICATE = 'certificate',
  RAW_MATERIAL = 'raw_material',
  COMPONENT = 'component',
  ASSEMBLY = 'assembly',
}

export enum ProvenanceStatus {
  ACTIVE = 'active',
  TRANSFERRED = 'transferred',
  CONSUMED = 'consumed',
  EXPIRED = 'expired',
  RECALLED = 'recalled',
  QUARANTINED = 'quarantined',
  DISPUTED = 'disputed',
  ARCHIVED = 'archived',
}

export enum BlockchainNetwork {
  ETHEREUM = 'ethereum',
  POLYGON = 'polygon',
  BSC = 'bsc',
  HYPERLEDGER_FABRIC = 'hyperledger_fabric',
  HYPERLEDGER_BESU = 'hyperledger_besu',
  COSMOS = 'cosmos',
  CUSTOM = 'custom',
  PRIVATE = 'private',
}

@Entity('provenance_records')
@Index(['organization_id', 'status'])
@Index(['record_type', 'status'])
@Index(['product_id', 'status'])
@Index(['batch_number', 'status'])
@Index(['serial_number', 'status'])
@Index(['blockchain_tx_hash'])
@Index(['blockchain_network', 'blockchain_address'])
export class ProvenanceRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: ProvenanceRecordType })
  @Index()
  record_type: ProvenanceRecordType;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  batch_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  lot_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  @Index()
  serial_number: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-enum', enum: ProvenanceStatus, default: ProvenanceStatus.ACTIVE })
  @Index()
  status: ProvenanceStatus;

  @Column({ type: 'simple-json', nullable: true })
  attributes: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  certifications: Array<{
    type: string;
    issuer: string;
    certificate_number: string;
    issued_at: string;
    expires_at?: string;
    document_url?: string;
    verified: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  compliance: {
    regulations?: string[];
    standards?: string[];
    audit_trail?: Array<{
      auditor: string;
      date: string;
      result: string;
      document_url?: string;
    }>;
  };

  @Column({ type: 'simple-json', nullable: true })
  sustainability: {
    carbon_footprint_kg_co2e?: number;
    water_usage_liters?: number;
    energy_consumption_kwh?: number;
    recycled_content_percent?: number;
    renewable_energy_percent?: number;
    certifications?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  origin: {
    country?: string;
    region?: string;
    facility?: string;
    coordinates?: { lat: number; lng: number };
    harvest_date?: string;
    production_date?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  current_location: {
    type: 'facility' | 'warehouse' | 'transit' | 'customer' | 'supplier';
    facility_id?: string;
    facility_name?: string;
    address?: string;
    coordinates?: { lat: number; lng: number };
    custody_holder?: string;
    since?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  quantity: {
    value: number;
    unit: string;
    original_value?: number;
    original_unit?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  packaging: {
    type: string;
    material: string;
    weight_kg?: number;
    dimensions_cm?: { l: number; w: number; h: number };
    seal_type?: string;
    seal_number?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  storage_conditions: {
    temperature_min_c?: number;
    temperature_max_c?: number;
    humidity_min_percent?: number;
    humidity_max_percent?: number;
    light_sensitive?: boolean;
    special_requirements?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  blockchain: {
    network: BlockchainNetwork;
    contract_address?: string;
    token_id?: string;
    token_standard?: 'ERC721' | 'ERC1155' | 'ERC20' | 'custom';
    tx_hash?: string;
    block_number?: number;
    address?: string;
    private_key_encrypted?: string;
    metadata_uri?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  ipfs: {
    cid?: string;
    gateway_url?: string;
    pinned: boolean;
    metadata_cid?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  digital_twin: {
    model_url?: string;
    sensor_data_url?: string;
    last_sync?: string;
    sync_frequency?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  quality: {
    grade?: string;
    test_results?: Array<{
      test_name: string;
      result: string;
      standard: string;
      tested_at: string;
      tested_by: string;
      document_url?: string;
    }>;
    expiry_date?: string;
    shelf_life_days?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  ownership_history: Array<{
    from_organization_id: string;
    from_organization_name: string;
    to_organization_id: string;
    to_organization_name: string;
    transfer_type: 'sale' | 'transfer' | 'consignment' | 'lease' | 'return' | 'recall';
    transfer_date: string;
    transaction_id?: string;
    blockchain_tx_hash?: string;
    value?: number;
    currency?: string;
    documents?: Array<{ type: string; url: string }>;
  }>;

  @Column({ type: 'int', default: 0 })
  transfer_count: number;

  @Column({ type: Date, nullable: true })
  last_transfer_at: Date;

  @Column({ type: 'uuid', nullable: true })
  created_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ type: 'uuid', nullable: true })
  updated_by: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => ProvenanceEvent, (event) => event.record)
  events: ProvenanceEvent[];
}