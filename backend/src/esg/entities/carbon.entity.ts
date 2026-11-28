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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Shipment } from '../../shipment/entities/shipment.entity';
import { Supplier } from '../../srm/entities/supplier.entity';

export enum EmissionScope {
  SCOPE1 = 'scope1',
  SCOPE2 = 'scope2',
  SCOPE3 = 'scope3',
}

export enum EmissionSource {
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

  // Scope 3
  PURCHASED_GOODS_SERVICES = 'purchased_goods_services',
  CAPITAL_GOODS = 'capital_goods',
  FUEL_ENERGY_RELATED = 'fuel_energy_related',
  UPSTREAM_TRANSPORTATION = 'upstream_transportation',
  WASTE_OPERATIONS = 'waste_operations',
  BUSINESS_TRAVEL = 'business_travel',
  EMPLOYEE_COMMUTING = 'employee_commuting',
  UPSTREAM_LEASED_ASSETS = 'upstream_leased_assets',
  DOWNSTREAM_TRANSPORTATION = 'downstream_transportation',
  PROCESSING_SOLD_PRODUCTS = 'processing_sold_products',
  USE_SOLD_PRODUCTS = 'use_sold_products',
  END_OF_LIFE_TREATMENT = 'end_of_life_treatment',
  DOWNSTREAM_LEASED_ASSETS = 'downstream_leased_assets',
  FRANCHISES = 'franchises',
  INVESTMENTS = 'investments',
}

export enum EmissionFactorSource {
  GHG_PROTOCOL = 'ghg_protocol',
  EPA = 'epa',
  DEFRA = 'defra',
  IEA = 'iea',
  IPCC = 'ipcc',
  CUSTOM = 'custom',
  SUPPLIER_SPECIFIC = 'supplier_specific',
}

export enum CarbonCreditType {
  VERRA_VCS = 'verra_vcs',
  GOLD_STANDARD = 'gold_standard',
  CDM = 'cdm',
  CAR = 'car', // Climate Action Reserve
  ACR = 'acr', // American Carbon Registry
  CUSTOM = 'custom',
}

export enum CarbonCreditStatus {
  AVAILABLE = 'available',
  RETIRED = 'retired',
  PENDING = 'pending',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

@Entity('esg_carbon_emissions')
@Index(['organization_id', 'scope', 'period_start', 'period_end'])
@Index(['organization_id', 'source'])
export class CarbonEmission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({
    type: 'enum',
    enum: EmissionScope,
  })
  scope: EmissionScope;

  @Column({
    type: 'enum',
    enum: EmissionSource,
  })
  source: EmissionSource;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  co2e_tonnes: number; // CO2 equivalent in tonnes

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  co2_tonnes: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  ch4_tonnes: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  n2o_tonnes: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  other_ghg_tonnes: number;

  @Column({ length: 50 })
  activity_unit: string; // kWh, liters, km, tonnes, etc;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  activity_amount: number;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  emission_factor: number; // kg CO2e per activity unit

  @Column({
    type: 'enum',
    enum: EmissionFactorSource,
  })
  emission_factor_source: EmissionFactorSource;

  @Column({ length: 200, nullable: true })
  emission_factor_reference: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  uncertainty_pct: number;

  @Column({ nullable: true })
  facility_id: string;

  @Column({ length: 200, nullable: true })
  facility_name: string;

  @Column({ nullable: true })
  shipment_id: string;

  @ManyToOne(() => Shipment, { nullable: true })
  @JoinColumn({ name: 'shipment_id' })
  shipment: Shipment;

  @Column({ nullable: true })
  supplier_id: string;

  @ManyToOne(() => Supplier, { nullable: true })
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column('simple-json', { nullable: true })
  calculation_methodology: {
    method: string;
    assumptions: string[];
    boundaries: string;
    allocation_method?: string;
  };

  @Column({ nullable: true })
  calculated_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'calculated_by' })
  calculator: User;

  @Column({ nullable: true })
  verified_by: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'verified_by' })
  verifier: User;

  @Column({ nullable: true })
  verified_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface CarbonEmissionCreateRequest {
  organization_id: string;
  scope: EmissionScope;
  source: EmissionSource;
  period_start: Date;
  period_end: Date;
  activity_unit: string;
  activity_amount: number;
  emission_factor: number;
  emission_factor_source: EmissionFactorSource;
  emission_factor_reference?: string;
  facility_id?: string;
  facility_name?: string;
  shipment_id?: string;
  supplier_id?: string;
  calculation_methodology?: CarbonEmission['calculation_methodology'];
}

export interface CarbonFootprintRequest {
  organization_id: string;
  period_start: Date;
  period_end: Date;
  scopes?: EmissionScope[];
  include_suppliers?: boolean;
  include_shipments?: boolean;
}

export interface CarbonFootprintResult {
  total_co2e: number;
  by_scope: Record<EmissionScope, number>;
  by_source: Record<EmissionSource, number>;
  by_facility: Record<string, number>;
  by_supplier: Record<string, number>;
  by_shipment?: Record<string, number>;
  uncertainty: number;
  methodology: string;
}

@Entity('esg_carbon_credits')
@Index(['organization_id', 'status'])
@Index(['project_id'])
export class CarbonCredit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 200 })
  project_id: string;

  @Column({ length: 300 })
  project_name: string;

  @Column({ type: 'text', nullable: true })
  project_description: string;

  @Column({
    type: 'enum',
    enum: CarbonCreditType,
  })
  credit_type: CarbonCreditType;

  @Column({ length: 100, nullable: true })
  vintage: string; // Year of emission reduction

  @Column({ length: 100, nullable: true })
  country: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  quantity_tonnes: number; // Tonnes CO2e

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  retired_quantity: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, default: 0 })
  available_quantity: number;

  @Column({
    type: 'enum',
    enum: CarbonCreditStatus,
    default: CarbonCreditStatus.AVAILABLE,
  })
  status: CarbonCreditStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  price_per_tonne: number;

  @Column({ length: 10, nullable: true })
  currency: string;

  @Column({ nullable: true })
  purchase_date: Date;

  @Column({ nullable: true })
  retirement_date: Date;

  @Column({ type: 'text', nullable: true })
  retirement_reason: string;

  @Column({ length: 200, nullable: true })
  registry_account: string;

  @Column({ length: 200, nullable: true })
  serial_number: string;

  @Column({ type: 'simple-json', nullable: true })
  certification_documents: string[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export interface CarbonCreditCreateRequest {
  organization_id: string;
  project_id: string;
  project_name: string;
  project_description?: string;
  credit_type: CarbonCreditType;
  vintage?: string;
  country?: string;
  region?: string;
  quantity_tonnes: number;
  price_per_tonne?: number;
  currency?: string;
  purchase_date?: Date;
  registry_account?: string;
  serial_number?: string;
  certification_documents?: string[];
}

export interface CarbonCreditRetirementRequest {
  credit_id: string;
  quantity_tonnes: number;
  retirement_reason: string;
}
