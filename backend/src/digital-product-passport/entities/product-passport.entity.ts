import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const PASSPORT_STATUS = [
  'draft',
  'active',
  'suspended',
  'archived',
] as const;
export type PassportStatus = (typeof PASSPORT_STATUS)[number];

export const PRODUCT_CATEGORY = [
  'electronics',
  'textiles',
  'battery',
  'furniture',
  'toys',
  'chemicals',
  'construction',
  'tyres',
  'mattresses',
  'other',
] as const;
export type ProductCategory = (typeof PRODUCT_CATEGORY)[number];

export const DATA_CARRIER = ['qr', 'rfid', 'nfc', 'barcode'] as const;
export type DataCarrier = (typeof DATA_CARRIER)[number];

export interface SubstanceOfConcern {
  name: string;
  cas_number?: string;
  concentration_ppm?: number;
  location?: string;
}

@Entity('product_passports')
@Index('IDX_product_passports_org_status', ['organization_id', 'status'])
@Index('IDX_product_passports_org_number', ['organization_id', 'passport_number'], { unique: true })
export class ProductPassport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 64 })
  passport_number: string;

  @Column({ length: 255 })
  product_name: string;

  @Column({ type: 'varchar', length: 60, default: 'other' })
  product_category: ProductCategory;

  @Column({ type: 'varchar', length: 32, nullable: true })
  gtin: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  model_number: string | null;

  @Column({ type: 'varchar', length: 128, nullable: true })
  serial_number: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  manufacturer_name: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  facility_location: string | null;

  @Column({ type: 'varchar', length: 2, nullable: true })
  country_of_origin: string | null;

  @Column({ type: 'varchar', length: 24, default: 'draft' })
  status: PassportStatus;

  // Compliance frameworks in scope (e.g. ESPR, Battery Regulation 2023/1542, REACH, RoHS)
  @Column({ type: 'simple-json', default: '[]' })
  compliance_frameworks: string[];

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  recycled_content_pct: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  carbon_footprint_kgco2e: number;

  @Column({ type: 'int', default: 0 })
  durability_score: number;

  @Column({ type: 'int', default: 0 })
  repairability_score: number;

  @Column({ type: 'int', default: 0 })
  recyclability_score: number;

  @Column({ type: 'simple-json', default: '[]' })
  substances_of_concern: SubstanceOfConcern[];

  @Column({ type: 'varchar', length: 16, default: 'qr' })
  data_carrier: DataCarrier;

  @Column({ type: 'text', nullable: true })
  passport_url: string | null;

  @Column({ type: 'simple-json', default: '{}' })
  technical_documentation: Record<string, unknown>;

  @Column({ type: Date, nullable: true })
  valid_until: string | null;

  @Column({ type: 'int', default: 0 })
  lifecycle_event_count: number;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
