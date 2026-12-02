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
import { Product } from '../../catalog/entities/product.entity';
import { PurchaseOrder } from '../../procurement/entities/purchase-order.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';

export enum EmissionScope {
  SCOPE_1 = 'scope_1',     // Direct emissions
  SCOPE_2 = 'scope_2',     // Indirect emissions from energy
  SCOPE_3 = 'scope_3',     // Value chain emissions
}

export enum EmissionCategory {
  // Scope 1
  STATIONARY_COMBUSTION = 'stationary_combustion',
  MOBILE_COMBUSTION = 'mobile_combustion',
  FUGITIVE_EMISSIONS = 'fugitive_emissions',
  PROCESS_EMISSIONS = 'process_emissions',

  // Scope 2
  PURCHASED_ELECTRICITY = 'purchased_electricity',
  PURCHASED_HEAT = 'purchased_heat',
  PURCHASED_STEAM = 'purchased_steam',
  PURCHASED_COOLING = 'purchased_cooling',

  // Scope 3 - Upstream
  PURCHASED_GOODS_SERVICES = 'purchased_goods_services',
  CAPITAL_GOODS = 'capital_goods',
  FUEL_ENERGY_RELATED = 'fuel_energy_related',
  UPSTREAM_TRANSPORTATION = 'upstream_transportation',
  WASTE_GENERATED = 'waste_generated',
  BUSINESS_TRAVEL = 'business_travel',
  EMPLOYEE_COMMUTING = 'employee_commuting',
  UPSTREAM_LEASED_ASSETS = 'upstream_leased_assets',

  // Scope 3 - Downstream
  DOWNSTREAM_TRANSPORTATION = 'downstream_transportation',
  PROCESSING_SOLD_PRODUCTS = 'processing_sold_products',
  USE_SOLD_PRODUCTS = 'use_sold_products',
  END_OF_LIFE_TREATMENT = 'end_of_life_treatment',
  DOWNSTREAM_LEASED_ASSETS = 'downstream_leased_assets',
  FRANCHISES = 'franchises',
  INVESTMENTS = 'investments',
}

export enum SustainabilityTargetType {
  ABSOLUTE_REDUCTION = 'absolute_reduction',
  INTENSITY_REDUCTION = 'intensity_reduction',
  RENEWABLE_ENERGY = 'renewable_energy',
  NET_ZERO = 'net_zero',
  SCIENCE_BASED = 'science_based',
  CUSTOM = 'custom',
}

export enum SustainabilityReportingFramework {
  GRI = 'gri',
  SASB = 'sasb',
  TCFD = 'tcfd',
  CDP = 'cdp',
  UNGC = 'ungc',
  ISSB = 'issb',
  ESRS = 'esrs',
  CUSTOM = 'custom',
}

export enum CertificationStatus {
  PENDING = 'pending',
  IN_PROGRESS = 'in_progress',
  CERTIFIED = 'certified',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

@Entity('emission_records')
@Index(['organization_id', 'scope', 'category'])
@Index(['organization_id', 'period_start', 'period_end'])
@Index(['organization_id', 'source_id', 'source_type'])
export class EmissionRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: EmissionScope })
  scope: EmissionScope;

  @Column({ type: 'simple-enum', enum: EmissionCategory })
  category: EmissionCategory;

  @Column({ length: 200 })
  source_name: string;

  @Column({ length: 100, nullable: true })
  source_type: string;

  @Column({ type: 'uuid', nullable: true })
  source_id: string;

  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  activity_value: number;

  @Column({ length: 50 })
  activity_unit: string;

  @Column({ type: 'decimal', precision: 15, scale: 6 })
  emission_factor: number;

  @Column({ length: 50 })
  emission_factor_unit: string;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  emissions_co2e: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  emissions_ch4: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  emissions_n2o: number;

  @Column({ type: 'simple-json', nullable: true })
  calculation_methodology: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  data_quality: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  calculated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'calculated_by' })
  calculator: User;

  @Column({ type: Date, nullable: true })
  verified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by' })
  verifier: User;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('emission_factors')
@Index(['organization_id', 'category', 'region'])
@Index(['category', 'region', 'is_active'])
export class EmissionFactor {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  organization_id: string;

  @ManyToOne(() => Organization, { nullable: true })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: EmissionCategory })
  category: EmissionCategory;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100, nullable: true })
  subcategory: string;

  @Column({ length: 100 })
  region: string;

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ type: 'decimal', precision: 15, scale: 6 })
  value: number;

  @Column({ length: 50 })
  unit: string;

  @Column({ length: 100 })
  source: string;

  @Column({ length: 100, nullable: true })
  source_year: string;

  @Column({ type: 'simple-json', nullable: true })
  uncertainty: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('sustainability_targets')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'type'])
export class SustainabilityTarget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: SustainabilityTargetType })
  type: SustainabilityTargetType;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  target_value: number;

  @Column({ length: 50 })
  target_unit: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  baseline_value: number;

  @Column({ type: Date })
  baseline_year: Date;

  @Column({ type: Date })
  target_year: Date;

  @Column({ type: 'simple-enum', enum: ['draft', 'active', 'achieved', 'missed', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'simple-json', nullable: true })
  milestones: Array<{
    year: number;
    target_value: number;
    achieved_value?: number;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  scope_boundary: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  methodology: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: Date, nullable: true })
  approved_at: Date;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('sustainability_reports')
@Index(['organization_id', 'framework', 'period_start'])
@Index(['organization_id', 'status'])
export class SustainabilityReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'simple-enum', enum: SustainabilityReportingFramework })
  framework: SustainabilityReportingFramework;

  @Column({ length: 100 })
  reporting_period: string;

  @Column({ type: Date })
  period_start: Date;

  @Column({ type: Date })
  period_end: Date;

  @Column({ type: 'simple-enum', enum: ['draft', 'in_review', 'published', 'archived'], default: 'draft' })
  status: string;

  @Column({ type: 'simple-json' })
  content: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  disclosures: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metrics: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  file_path: string;

  @Column({ type: 'uuid', nullable: true })
  prepared_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'prepared_by' })
  preparer: User;

  @Column({ type: Date, nullable: true })
  published_at: Date;

  @Column({ type: 'uuid', nullable: true })
  approved_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by' })
  approver: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('supplier_sustainability_assessments')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'status'])
@Index(['assessment_date'])
export class SupplierSustainabilityAssessment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @Column({ type: Date })
  assessment_date: Date;

  @Column({ type: 'simple-enum', enum: ['self_assessment', 'third_party', 'on_site_audit', 'document_review'] })
  assessment_type: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  overall_score: number;

  @Column({ type: 'simple-json', nullable: true })
  environmental_score: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  social_score: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  governance_score: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  findings: Array<{
    category: string;
    issue: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    recommendation: string;
    due_date?: string;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  action_plan: Record<string, any>;

  @Column({ type: 'simple-enum', enum: ['pending', 'in_progress', 'completed', 'approved', 'rejected'], default: 'pending' })
  status: string;

  @Column({ type: 'uuid', nullable: true })
  assessed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assessed_by' })
  assessor: User;

  @Column({ type: Date, nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('product_sustainability')
@Index(['organization_id', 'product_id'])
export class ProductSustainability {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  carbon_footprint: number;

  @Column({ length: 50, nullable: true })
  carbon_footprint_unit: string;

  @Column({ type: 'simple-json', nullable: true })
  lifecycle_assessment: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  material_composition: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  recyclability: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  circularity_indicators: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  certifications: Array<{
    name: string;
    issuer: string;
    certificate_number: string;
    issued_date: string;
    expiry_date: string;
    status: CertificationStatus;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  environmental_claims: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  social_claims: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('sustainability_initiatives')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'category'])
export class SustainabilityInitiative {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: [
      'energy_efficiency',
      'renewable_energy',
      'waste_reduction',
      'water_conservation',
      'sustainable_procurement',
      'green_logistics',
      'circular_economy',
      'biodiversity',
      'community_engagement',
      'employee_wellbeing',
      'diversity_inclusion',
      'ethical_sourcing',
      'custom',
    ],
  })
  category: string;

  @Column({ type: 'simple-enum', enum: ['planned', 'in_progress', 'completed', 'on_hold', 'cancelled'], default: 'planned' })
  status: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  estimated_investment: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  actual_investment: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  estimated_emission_reduction: number;

  @Column({ type: 'decimal', precision: 15, scale: 3, nullable: true })
  actual_emission_reduction: number;

  @Column({ type: 'simple-json', nullable: true })
  kpis: Record<string, any>;

  @Column({ type: Date, nullable: true })
  start_date: Date;

  @Column({ type: Date, nullable: true })
  target_date: Date;

  @Column({ type: Date, nullable: true })
  completion_date: Date;

  @Column({ type: 'uuid', nullable: true })
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}

@Entity('sustainability_analytics')
@Index(['organization_id', 'date'])
@Index(['organization_id', 'metric_type'])
export class SustainabilityAnalytics {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: Date })
  date: Date;

  @Column({ length: 100 })
  metric_type: string;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  value: number;

  @Column({ length: 50 })
  unit: string;

  @Column({ type: 'simple-json', nullable: true })
  breakdown: Record<string, any>;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ type: Date })
  created_at: Date;

  @UpdateDateColumn({ type: Date })
  updated_at: Date;
}
