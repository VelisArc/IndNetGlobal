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
import { SupplierScorecard } from './scorecard.entity';
import { SupplierContract } from './contract.entity';
import { SupplierRisk } from './risk.entity';
import { SupplierQualification } from './qualification.entity';
import { SupplierOnboarding } from './onboarding.entity';

export enum SupplierTier {
  STRATEGIC = 'strategic',
  PREFERRED = 'preferred',
  APPROVED = 'approved',
  CONDITIONAL = 'conditional',
  NEW = 'new',
  PHASED_OUT = 'phased_out',
  BLACKLISTED = 'blacklisted',
}

export enum SupplierStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ON_HOLD = 'on_hold',
  PENDING_REVIEW = 'pending_review',
  DISQUALIFIED = 'disqualified',
}

export enum SupplierCategory {
  RAW_MATERIALS = 'raw_materials',
  COMPONENTS = 'components',
  FINISHED_GOODS = 'finished_goods',
  SERVICES = 'services',
  MRO = 'mro',
  LOGISTICS = 'logistics',
  IT = 'it',
  MARKETING = 'marketing',
  PROFESSIONAL_SERVICES = 'professional_services',
  OTHER = 'other',
}

@Entity('srm_suppliers')
@Index(['organization_id', 'tier'])
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
@Index(['supplier_org_id'])
export class Supplier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  supplier_org_id: string; // Link to supplier's organization on platform

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'supplier_org_id' })
  supplierOrganization: Organization;

  @Column({ length: 300 })
  name: string;

  @Column({ length: 100, nullable: true })
  code: string; // Internal supplier code

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: SupplierCategory,
    default: SupplierCategory.OTHER,
  })
  category: SupplierCategory;

  @Column({
    type: 'enum',
    enum: SupplierTier,
    default: SupplierTier.NEW,
  })
  tier: SupplierTier;

  @Column({
    type: 'enum',
    enum: SupplierStatus,
    default: SupplierStatus.ACTIVE,
  })
  status: SupplierStatus;

  // Contact Information
  @Column({ length: 200, nullable: true })
  primary_contact_name: string;

  @Column({ length: 100, nullable: true })
  primary_contact_email: string;

  @Column({ length: 50, nullable: true })
  primary_contact_phone: string;

  @Column({ length: 100, nullable: true })
  primary_contact_title: string;

  @Column({ type: 'text', nullable: true })
  address: string;

  @Column({ length: 100, nullable: true })
  city: string;

  @Column({ length: 100, nullable: true })
  state: string;

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ length: 20, nullable: true })
  postal_code: string;

  // Business Details
  @Column({ length: 100, nullable: true })
  tax_id: string;

  @Column({ length: 100, nullable: true })
  registration_number: string;

  @Column({ length: 100, nullable: true })
  duns_number: string;

  @Column({ nullable: true })
  founded_year: number;

  @Column({ nullable: true })
  employee_count: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  annual_revenue: number;

  @Column({ length: 10, nullable: true })
  currency: string;

  @Column('simple-json', { nullable: true })
  capabilities: string[];

  @Column('simple-json', { nullable: true })
  certifications: Array<{
    name: string;
    issuer: string;
    issued_date: string;
    expiry_date?: string;
    certificate_number?: string;
  }>;

  @Column('simple-json', { nullable: true })
  compliance: {
    iso_9001: boolean;
    iso_14001: boolean;
    iso_45001: boolean;
    iso_27001: boolean;
    soc2: boolean;
    gdpr: boolean;
    rohs: boolean;
    reach: boolean;
    conflict_minerals: boolean;
    custom: Record<string, boolean>;
  };

  @Column('simple-json', { nullable: true })
  diversity: {
    minority_owned: boolean;
    women_owned: boolean;
    veteran_owned: boolean;
    disabled_owned: boolean;
    lgbt_owned: boolean;
    small_business: boolean;
    certifications: string[];
  };

  @Column('simple-json', { nullable: true })
  esg_data: {
    carbon_emissions_scope1: number;
    carbon_emissions_scope2: number;
    carbon_emissions_scope3: number;
    renewable_energy_pct: number;
    water_usage: number;
    waste_recycled_pct: number;
    diversity_pct: number;
    safety_incidents: number;
    community_investment: number;
    governance_score: number;
  };

  // Financial
  @Column({ length: 50, nullable: true })
  payment_terms: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  credit_limit: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  outstanding_balance: number;

  @Column({ length: 10, nullable: true })
  billing_currency: string;

  @Column('simple-json', { nullable: true })
  bank_details: {
    bank_name: string;
    account_name: string;
    account_number: string;
    routing_number: string;
    swift_bic: string;
    iban: string;
  };

  // Relationship
  @Column({ nullable: true })
  relationship_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'relationship_manager_id' })
  relationshipManager: User;

  @Column({ nullable: true })
  contract_manager_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'contract_manager_id' })
  contractManager: User;

  @Column({ type: 'date', nullable: true })
  first_order_date: Date;

  @Column({ type: 'date', nullable: true })
  last_order_date: Date;

  @Column({ type: 'int', default: 0 })
  total_orders: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  lifetime_spend: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  ytd_spend: number;

  @Column({ type: 'int', default: 0 })
  active_contracts: number;

  @Column({ nullable: true })
  next_review_date: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column('simple-json', { nullable: true })
  tags: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => SupplierScorecard, s => s.supplier)
  scorecards: SupplierScorecard[];

  @OneToMany(() => SupplierContract, c => c.supplier)
  contracts: SupplierContract[];

  @OneToMany(() => SupplierRisk, r => r.supplier)
  risks: SupplierRisk[];

  @OneToMany(() => SupplierQualification, q => q.supplier)
  qualifications: SupplierQualification[];

  @OneToMany(() => SupplierOnboarding, o => o.supplier)
  onboarding: SupplierOnboarding[];
}

export interface SupplierCreateRequest {
  organization_id: string;
  supplier_org_id?: string;
  name: string;
  code?: string;
  description?: string;
  category: SupplierCategory;
  tier?: SupplierTier;
  status?: SupplierStatus;
  primary_contact_name?: string;
  primary_contact_email?: string;
  primary_contact_phone?: string;
  primary_contact_title?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  postal_code?: string;
  tax_id?: string;
  registration_number?: string;
  duns_number?: string;
  founded_year?: number;
  employee_count?: number;
  annual_revenue?: number;
  currency?: string;
  capabilities?: string[];
  certifications?: Supplier['certifications'];
  compliance?: Supplier['compliance'];
  diversity?: Supplier['diversity'];
  payment_terms?: string;
  credit_limit?: number;
  billing_currency?: string;
  bank_details?: Supplier['bank_details'];
  relationship_manager_id?: string;
  contract_manager_id?: string;
  notes?: string;
  tags?: string[];
}

export interface SupplierUpdateRequest extends Partial<SupplierCreateRequest> {}

export interface SupplierSearchRequest {
  organization_id: string;
  query?: string;
  tier?: SupplierTier;
  status?: SupplierStatus;
  category?: SupplierCategory;
  country?: string;
  tags?: string[];
  min_spend?: number;
  max_spend?: number;
  has_active_contracts?: boolean;
  page?: number;
  limit?: number;
  sort_by?: string;
  sort_order?: 'ASC' | 'DESC';
}
