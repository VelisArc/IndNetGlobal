import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';

export enum PassportStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  REVOKED = 'revoked',
  EXPIRED = 'expired',
}

export enum PassportCategory {
  TEXTILES = 'textiles',
  BATTERIES = 'batteries',
  ELECTRONICS = 'electronics',
  FURNITURE = 'furniture',
  CONSTRUCTION_PRODUCTS = 'construction_products',
  VEHICLES = 'vehicles',
  TYRES = 'tyres',
  CHEMICALS = 'chemicals',
  PACKAGING = 'packaging',
  OTHER = 'other',
}

export enum DataCarrierType {
  QR = 'qr',
  NFC = 'nfc',
  RFID = 'rfid',
  URL = 'url',
  BARCODE = 'barcode',
}

export enum PassportEventType {
  MANUFACTURED = 'manufactured',
  IMPORTED = 'imported',
  PLACED_ON_MARKET = 'placed_on_market',
  SOLD = 'sold',
  REPAIRED = 'repaired',
  REFURBISHED = 'refurbished',
  REMANUFACTURED = 'remanufactured',
  SPARE_PART_REPLACED = 'spare_part_replaced',
  RECALLED = 'recalled',
  RECYCLED = 'recycled',
  TRANSFERRED = 'transferred',
  CERTIFIED = 'certified',
  DATA_UPDATED = 'data_updated',
}

export enum AccessTier {
  PUBLIC = 'public',
  PARTNER = 'partner',
  AUTHORITY = 'authority',
  INTERNAL = 'internal',
}

export enum ComplianceStatus {
  PASS = 'pass',
  FAIL = 'fail',
  WARN = 'warn',
  NOT_APPLICABLE = 'not_applicable',
}

export interface PassportMaterial {
  name: string;
  percentage: number;
  recycled_percentage: number;
  recyclable: boolean;
  hazardous: boolean;
  substance_of_concern?: string;
}

export interface CircularityProfile {
  overall_score: number;
  recycled_content_score: number;
  recyclability_score: number;
  durability_score: number;
  repairability_score: number;
  band: 'A' | 'B' | 'C' | 'D' | 'E';
}

@Entity('dpp_passports')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'gtin'])
@Index(['organization_id', 'category'])
@Index(['organization_id', 'serial_number'], { unique: true })
export class DppPassport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  product_name: string;

  @Column({ length: 64, nullable: true })
  gtin: string;

  @Column({ length: 128 })
  serial_number: string;

  @Column({ type: 'simple-enum', enum: PassportCategory, default: PassportCategory.OTHER })
  category: PassportCategory;

  @Column({ length: 255, nullable: true })
  brand: string;

  @Column({ length: 255, nullable: true })
  manufacturer: string;

  @Column({ length: 128, nullable: true })
  batch_number: string;

  @Column({ length: 2, nullable: true })
  country_of_origin: string;

  @Column({ type: 'simple-enum', enum: PassportStatus, default: PassportStatus.DRAFT })
  status: PassportStatus;

  @Column({ type: 'simple-enum', enum: DataCarrierType, default: DataCarrierType.QR })
  data_carrier_type: DataCarrierType;

  @Column({ type: 'text', nullable: true })
  data_carrier_payload: string;

  @Column({ type: 'simple-json', nullable: true })
  materials: PassportMaterial[];

  @Column({ type: 'simple-json', nullable: true })
  circularity: CircularityProfile;

  @Column({ type: 'decimal', precision: 12, scale: 3, nullable: true })
  carbon_footprint_kg: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  recycled_content_percentage: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  repairability_score: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  durability_score: number;

  @Column({ type: 'simple-json', nullable: true })
  certifications: Array<{ scheme: string; certificate_number: string; valid_until?: string }>;

  @Column({ type: 'simple-json', nullable: true })
  compliance_summary: { status: ComplianceStatus; passed: number; failed: number; warned: number; last_checked_at: string };

  @Column({ type: 'text', nullable: true })
  current_event_hash: string;

  @Column({ type: 'int', default: 0 })
  event_count: number;

  @Column({ type: 'timestamptz', nullable: true })
  last_event_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  issued_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  expires_at: Date;

  @Column({ type: 'text', nullable: true })
  revocation_reason: string;

  @OneToMany(() => DppPassportEvent, (e) => e.passport)
  events: DppPassportEvent[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('dpp_passport_events')
@Index(['organization_id', 'passport_id'])
@Index(['organization_id', 'event_type'])
@Index(['passport_id', 'occurred_at'])
export class DppPassportEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  passport_id: string;

  @ManyToOne(() => DppPassport, (p) => p.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'passport_id' })
  passport: DppPassport;

  @Column({ type: 'simple-enum', enum: PassportEventType })
  event_type: PassportEventType;

  @Column({ length: 255, nullable: true })
  actor: string;

  @Column({ length: 255, nullable: true })
  location: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, unknown>;

  @Column({ type: 'text' })
  previous_hash: string;

  @Column({ type: 'text' })
  event_hash: string;

  @Column({ type: 'timestamptz' })
  occurred_at: Date;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('dpp_access_grants')
@Index(['organization_id', 'passport_id'])
@Index(['organization_id', 'tier'])
export class DppAccessGrant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  passport_id: string;

  @ManyToOne(() => DppPassport, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'passport_id' })
  passport: DppPassport;

  @Column({ type: 'simple-enum', enum: AccessTier })
  tier: AccessTier;

  @Column({ length: 255 })
  grantee: string;

  @Column({ length: 255, nullable: true })
  granted_by: string;

  @Column({ type: 'jsonb', nullable: true })
  scopes: string[];

  @Column({ default: false })
  revoked: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  expires_at: Date;

  @CreateDateColumn()
  created_at: Date;
}

@Entity('dpp_compliance_checks')
@Index(['organization_id', 'passport_id'])
@Index(['organization_id', 'status'])
export class DppComplianceCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  passport_id: string;

  @ManyToOne(() => DppPassport, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'passport_id' })
  passport: DppPassport;

  @Column({ length: 64 })
  rule_code: string;

  @Column({ length: 255 })
  rule_name: string;

  @Column({ length: 64 })
  regulation: string;

  @Column({ type: 'simple-enum', enum: ComplianceStatus })
  status: ComplianceStatus;

  @Column({ type: 'text', nullable: true })
  detail: string;

  @Column({ type: 'timestamptz' })
  checked_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
