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
import { User } from '../../iam/entities/user.entity';
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';

export enum ScreeningList {
  SDN = 'sdn',                    // OFAC Specially Designated Nationals
  DPL = 'dpl',                    // BIS Denied Persons List
  UE = 'ue',                      // BIS Unverified List
  EL = 'el',                      // BIS Entity List
  MEU = 'meu',                    // BIS Military End-User List
  FSE = 'fse',                    // BIS Foreign Sanctions Evaders
  NONPROLIF = 'nonprolif',       // Nonproliferation sanctions
  SSI = 'ssi',                    // Sectoral Sanctions Identifications
  EU_SANCTIONS = 'eu_sanctions',  // EU Consolidated List
  UK_SANCTIONS = 'uk_sanctions',  // UK Sanctions List
  UN_SANCTIONS = 'un_sanctions',  // UN Security Council Consolidated List
  CUSTOM = 'custom',
}

export enum ScreeningMatchType {
  EXACT = 'exact',
  FUZZY = 'fuzzy',
  ALIAS = 'alias',
  ADDRESS = 'address',
  ID_NUMBER = 'id_number',
}

export enum ScreeningDisposition {
  PENDING = 'pending',
  CLEAR = 'clear',
  POTENTIAL_MATCH = 'potential_match',
  CONFIRMED_MATCH = 'confirmed_match',
  FALSE_POSITIVE = 'false_positive',
  ESCALATED = 'escalated',
}

export enum ExportControlClassification {
  EAR99 = 'EAR99',
  CCL = 'CCL',           // Commerce Control List
  ITAR = 'ITAR',         // International Traffic in Arms Regulations
  NUCLEAR = 'NUCLEAR',   // Nuclear Regulatory Commission
  CHEMICAL = 'CHEMICAL', // Chemical Weapons Convention
  BIOLGICAL = 'BIOLOGICAL', // Biological Weapons Convention
}

export enum LicenseStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  DENIED = 'denied',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum EndUseCertificateType {
  END_USER = 'end_user',
  END_USE = 'end_use',
  ULTIMATE_CONSIGNEE = 'ultimate_consignee',
  INTERMEDIATE_CONSIGNEE = 'intermediate_consignee',
}

@Entity('trade_compliance_screening_lists')
@Index(['organization_id', 'list_type'])
@Index(['organization_id', 'is_active'])
export class ScreeningListRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: ScreeningList })
  list_type: ScreeningList;

  @Column({ length: 200 })
  list_name: string;

  @Column({ type: 'text', nullable: true })
  source_url: string;

  @Column({ type: Date, nullable: true })
  last_updated: Date;

  @Column({ type: 'int', default: 0 })
  record_count: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('trade_compliance_denied_parties')
@Index(['organization_id', 'list_type'])
@Index(['organization_id', 'name'])
@Index(['organization_id', 'country'])
export class DeniedParty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: ScreeningList })
  list_type: ScreeningList;

  @Column({ length: 500 })
  name: string;

  @Column({ type: 'simple-json', nullable: true })
  aliases: string[];

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ type: 'text', nullable: true })
  id_numbers: string; // Passport, tax ID, registration numbers

  @Column({ type: 'text', nullable: true })
  remarks: string;

  @Column({ type: 'simple-json', nullable: true })
  raw_data: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;

  @OneToMany(() => ScreeningResult, (r) => r.matched_party)
  screening_results: ScreeningResult[];
}

@Entity('trade_compliance_screenings')
@Index(['organization_id', 'disposition'])
@Index(['organization_id', 'screened_entity_type'])
@Index(['organization_id', 'screened_entity_id'])
@Index(['organization_id', 'created_at'])
export class ScreeningResult {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  screened_entity_type: string; // 'supplier', 'customer', 'counterparty', 'employee', 'bank'

  @Column({ type: 'uuid' })
  screened_entity_id: string;

  @Column({ length: 255 })
  screened_name: string;

  @Column({ type: 'simple-json', nullable: true })
  screened_details: Record<string, any>; // { address, country, id_numbers, ... }

  @Column({ type: 'simple-enum', enum: ScreeningDisposition, default: ScreeningDisposition.PENDING })
  disposition: ScreeningDisposition;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  match_score: number; // 0-100

  @Column({ type: 'simple-enum', enum: ScreeningMatchType, nullable: true })
  match_type: ScreeningMatchType;

  @Column({ type: 'uuid', nullable: true })
  matched_party_id: string;

  @ManyToOne(() => DeniedParty, { nullable: true })
  @JoinColumn({ name: 'matched_party_id' })
  matched_party: DeniedParty;

  @Column({ type: 'simple-json', nullable: true })
  matched_fields: Record<string, any>; // { field: 'name', value: '...', matched_value: '...' }

  @Column({ type: 'text', nullable: true })
  resolution_notes: string;

  @Column({ type: 'uuid', nullable: true })
  resolved_by: string;

  @Column({ type: Date, nullable: true })
  resolved_at: Date;

  @Column({ type: 'boolean', default: false })
  is_batch: boolean;

  @Column({ type: 'uuid', nullable: true })
  batch_id: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('trade_compliance_export_classifications')
@Index(['organization_id', 'classification'])
@Index(['organization_id', 'eccn'])
@Index(['organization_id', 'is_active'])
export class ExportClassification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  product_name: string;

  @Column({ type: 'simple-enum', enum: ExportControlClassification })
  classification: ExportControlClassification;

  @Column({ length: 50, nullable: true })
  eccn: string; // Export Control Classification Number

  @Column({ length: 50, nullable: true })
  usml_category: string; // US Munitions List category

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', nullable: true })
  controls: Record<string, any>; // { reason: 'NS', countries: ['*'], ... }

  @Column({ type: 'simple-json', nullable: true })
  license_requirements: Record<string, any>; // { 'CN': 'required', 'RU': 'presumption_of_denial' }

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'uuid', nullable: true })
  classified_by: string;

  @Column({ type: Date, nullable: true })
  classified_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('trade_compliance_licenses')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'license_type'])
@Index(['organization_id', 'expiry_date'])
@Index(['license_number'], { unique: true })
export class ExportLicense {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  license_number: string;

  @Column({ type: 'simple-enum', enum: LicenseStatus, default: LicenseStatus.DRAFT })
  status: LicenseStatus;

  @Column({ type: 'simple-enum', enum: ['SGL', 'AGL', 'DGL', 'TSL', 'OTHER'] })
  license_type: string; // Standard General License, etc.

  @Column({ length: 500 })
  description: string;

  @Column({ type: 'simple-json' })
  commodity_details: Array<{
    eccn: string;
    description: string;
    quantity: string;
    unit: string;
    value_usd: number;
  }>;

  @Column({ type: 'simple-json' })
  parties: Record<string, any>; // { exporter, ultimate_consignee, end_user, intermediate_consignees: [] }

  @Column({ type: 'simple-json', nullable: true })
  end_use_certificates: Array<{
    type: EndUseCertificateType;
    certificate_number: string;
    issuing_authority: string;
    issue_date: string;
    expiry_date: string;
    file_path: string;
  }>;

  @Column({ type: Date, nullable: true })
  issue_date: Date;

  @Column({ type: Date, nullable: true })
  expiry_date: Date;

  @Column({ type: 'text', nullable: true })
  conditions: string;

  @Column({ type: 'text', nullable: true })
  denial_reason: string;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('trade_compliance_end_use_certificates')
@Index(['organization_id', 'type'])
@Index(['organization_id', 'status'])
@Index(['certificate_number'])
export class EndUseCertificate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: EndUseCertificateType })
  type: EndUseCertificateType;

  @Column({ length: 100 })
  certificate_number: string;

  @Column({ length: 200 })
  issuing_authority: string;

  @Column({ length: 100 })
  issuing_country: string;

  @Column({ type: Date })
  issue_date: Date;

  @Column({ type: Date })
  expiry_date: Date;

  @Column({ type: 'text', nullable: true })
  commodity_description: string;

  @Column({ type: 'text', nullable: true })
  end_user_name: string;

  @Column({ type: 'text', nullable: true })
  end_user_address: string;

  @Column({ type: 'text', nullable: true })
  end_use_description: string;

  @Column({ length: 500, nullable: true })
  file_path: string;

  @Column({ type: 'simple-enum', enum: ['valid', 'expired', 'revoked', 'pending_verification'], default: 'pending_verification' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  verification_results: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('trade_compliance_country_risk')
@Index(['organization_id', 'country_code'], { unique: true })
export class CountryRisk {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 3 })
  country_code: string;

  @Column({ length: 100 })
  country_name: string;

  @Column({ type: 'simple-enum', enum: ['low', 'medium', 'high', 'extreme', 'embargoed'], default: 'low' })
  risk_level: string;

  @Column({ type: 'simple-json', nullable: true })
  sanctions_programs: string[];

  @Column({ type: 'boolean', default: false })
  is_embargoed: boolean;

  @Column({ type: 'boolean', default: false })
  requires_license: boolean;

  @Column({ type: 'simple-json', nullable: true })
  restricted_parties_count: Record<string, number>;

  @Column({ type: 'simple-json', nullable: true })
  special_requirements: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('trade_compliance_audit_trail')
@Index(['organization_id', 'entity_type', 'entity_id'])
@Index(['organization_id', 'created_at'])
export class ComplianceAuditTrail {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 100 })
  entity_type: string; // 'screening', 'license', 'classification', 'certificate'

  @Column({ type: 'uuid' })
  entity_id: string;

  @Column({ length: 100 })
  action: string; // 'created', 'updated', 'screened', 'resolved', 'approved', 'denied', 'verified'

  @Column({ type: 'uuid', nullable: true })
  actor_user_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'actor_user_id' })
  actor: User;

  @Column({ type: 'simple-json', nullable: true })
  before_state: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  after_state: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;
}
