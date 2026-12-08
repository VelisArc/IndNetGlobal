import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum CarbonProjectType {
  AFFORESTATION = 'afforestation',
  REFORESTATION = 'reforestation',
  RENEWABLE_ENERGY = 'renewable_energy',
  ENERGY_EFFICIENCY = 'energy_efficiency',
  METHANE_CAPTURE = 'methane_capture',
  AGRICULTURE = 'agriculture',
  WASTE_MANAGEMENT = 'waste_management',
  CARBON_CAPTURE = 'carbon_capture',
}

export enum CarbonProjectStatus {
  DRAFT = 'draft',
  VALIDATION = 'validation',
  REGISTERED = 'registered',
  IMPLEMENTED = 'implemented',
  VERIFIED = 'verified',
  ISSUED = 'issued',
  RETIRED = 'retired',
  SUSPENDED = 'suspended',
}

export enum CarbonStandard {
  VERRA_VCS = 'verra_vcs',
  GOLD_STANDARD = 'gold_standard',
  AMERICAN_CARBON_REGISTRY = 'american_carbon_registry',
  CLIMATE_ACTION_RESERVE = 'climate_action_reserve',
  PEFC = 'pefc',
  FSC = 'fsc',
}

@Entity('carbon_projects')
@Index(['organization_id', 'status'])
@Index(['project_type'])
@Index(['carbon_standard'])
@Index(['created_at'])
export class CarbonProject {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CarbonProjectType })
  project_type: CarbonProjectType;

  @Column({ type: 'enum', enum: CarbonProjectStatus, default: CarbonProjectStatus.DRAFT })
  status: CarbonProjectStatus;

  @Column({ type: 'enum', enum: CarbonStandard })
  carbon_standard: CarbonStandard;

  @Column({ type: 'text', nullable: true })
  project_location: string;

  @Column({ type: 'text', nullable: true })
  country: string;

  @Column({ type: 'date', nullable: true })
  start_date: Date;

  @Column({ type: 'date', nullable: true })
  end_date: Date;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimated_annual_reduction: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_credits_issued: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_credits_retired: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  total_credits_available: number;

  @Column({ type: 'jsonb', default: {} })
  methodology: any;

  @Column({ type: 'jsonb', default: {} })
  baseline_scenario: any;

  @Column({ type: 'jsonb', default: [] })
  verification_reports: any[];

  @Column({ type: 'jsonb', default: [] })
  monitoring_reports: any[];

  @Column({ type: 'text', nullable: true })
  registry_id: string;

  @Column({ type: 'jsonb', default: {} })
  stakeholders: any;

  @Column({ type: 'jsonb', default: {} })
  risk_assessment: any;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  price_per_credit_usd: number;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('carbon_credits')
@Index(['organization_id', 'project_id'])
@Index(['status'])
@Index(['vintage_year'])
export class CarbonCredit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  project_id: string;

  @Column({ type: 'varchar' })
  credit_serial_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  quantity: number;

  @Column({ type: 'integer' })
  vintage_year: number;

  @Column({ type: 'varchar', default: 'available' })
  status: string;

  @Column({ type: 'date', nullable: true })
  retirement_date: Date;

  @Column({ type: 'text', nullable: true })
  retired_by: string;

  @Column({ type: 'text', nullable: true })
  retirement_reason: string;

  @Column({ type: 'jsonb', default: {} })
  retirement_evidence: any;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
