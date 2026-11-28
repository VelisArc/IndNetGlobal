import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { CarbonCreditEntity } from './carbon-credit.entity';
import { VerificationEntity } from './verification.entity';

export enum ProjectType {
  REFORESTATION = 'reforestation',
  AFORESTATION = 'afforestation',
  REDD = 'redd', // Reducing Emissions from Deforestation and Forest Degradation
  IFM = 'ifm', // Improved Forest Management
  RENEWABLE_ENERGY = 'renewable_energy',
  ENERGY_EFFICIENCY = 'energy_efficiency',
  METHANE_CAPTURE = 'methane_capture',
  NITROUS_OXIDE = 'nitrous_oxide',
  HFC_DESTRUCTION = 'hfc_destruction',
  AGRICULTURE = 'agriculture',
  BLUE_CARBON = 'blue_carbon', // Mangroves, seagrass, salt marshes
  DIRECT_AIR_CAPTURE = 'direct_air_capture',
  BIOCHAR = 'biochar',
  ENHANCED_WEATHERING = 'enhanced_weathering',
  OTHER = 'other',
}

export enum ProjectStandard {
  VCS = 'vcs', // Verified Carbon Standard
  GOLD_STANDARD = 'gold_standard',
  CDM = 'cdm', // Clean Development Mechanism
  CAR = 'car', // Climate Action Reserve
  ACR = 'acr', // American Carbon Registry
  PLAN_VIVO = 'plan_vivo',
  SOCIAL_CARBON = 'social_carbon',
  CCB = 'ccb', // Climate, Community & Biodiversity
  SDVISTA = 'sdvista', // Sustainable Development VISTA
  CUSTOM = 'custom',
}

export enum ProjectStatus {
  DEVELOPMENT = 'development',
  VALIDATION = 'validation',
  REGISTERED = 'registered',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  TERMINATED = 'terminated',
  EXPIRED = 'expired',
}

@Entity('carbon_projects')
@Index(['organization_id', 'status'])
@Index(['standard', 'project_id'], { unique: true })
@Index(['country', 'status'])
export class CarbonProjectEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ length: 100 })
  project_id: string; // Standard-specific project ID

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ProjectType,
  })
  type: ProjectType;

  @Column({
    type: 'enum',
    enum: ProjectStandard,
  })
  standard: ProjectStandard;

  @Column({
    type: 'enum',
    enum: ProjectStatus,
    default: ProjectStatus.DEVELOPMENT,
  })
  status: ProjectStatus;

  @Column({ length: 100 })
  country: string;

  @Column({ length: 100, nullable: true })
  region: string;

  @Column({ length: 200, nullable: true })
  location: string;

  @Column({ type: 'jsonb', nullable: true })
  coordinates: {
    latitude: number;
    longitude: number;
    boundary_geojson?: any;
  };

  @Column({ nullable: true })
  start_date: Date;

  @Column({ nullable: true })
  end_date: Date;

  @Column({ nullable: true })
  crediting_period_start: Date;

  @Column({ nullable: true })
  crediting_period_end: Date;

  @Column({ default: 0 })
  total_area_hectares: number;

  @Column({ type: 'jsonb', nullable: true })
  methodology: {
    id: string;
    name: string;
    version: string;
    applicability_conditions: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  baseline: {
    scenario: string;
    emissions_tco2e_per_year: number;
    calculation_method: string;
    key_parameters: Record<string, any>;
  };

  @Column({ type: 'jsonb', nullable: true })
  projected_credits: {
    annual_tco2e: number;
    total_tco2e: number;
    vintage_years: number[];
  };

  @Column({ type: 'jsonb', nullable: true })
  co_benefits: {
    sdg_targets: string[];
    biodiversity: boolean;
    community_benefits: string[];
    gender_equality: boolean;
    indigenous_rights: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  documents: Array<{
    type: 'pdd' | 'validation_report' | 'verification_report' | 'monitoring_report' | 'registration_certificate' | 'other';
    document_id: string;
    name: string;
    url: string;
    hash: string;
    date: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  registry_accounts: Array<{
    registry: string;
    account_id: string;
    account_name: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CarbonCreditEntity, (c) => c.project)
  credits: CarbonCreditEntity[];

  @OneToMany(() => VerificationEntity, (v) => v.project)
  verifications: VerificationEntity[];
}