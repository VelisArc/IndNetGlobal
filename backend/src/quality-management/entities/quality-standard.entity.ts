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
import { Product } from '../../catalog/entities/product.entity';
import { User } from '../../iam/entities/user.entity';

export enum QualityStandardType {
  ISO = 'iso',
  ASTM = 'astm',
  DIN = 'din',
  JIS = 'jis',
  ASME = 'asme',
  API = 'api',
  CUSTOMER = 'customer',
  INTERNAL = 'internal',
  REGULATORY = 'regulatory',
  INDUSTRY = 'industry',
}

export enum QualityStandardStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  SUPERSEDED = 'superseded',
  WITHDRAWN = 'withdrawn',
}

@Entity('qm_quality_standards')
@Index(['organization_id', 'code'])
@Index(['organization_id', 'standard_type', 'status'])
@Index(['organization_id', 'product_id'])
export class QualityStandard {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: QualityStandardType })
  standard_type: QualityStandardType;

  @Column({ type: 'enum', enum: QualityStandardStatus, default: QualityStandardStatus.DRAFT })
  status: QualityStandardStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  version: string;

  @Column({ type: 'date', nullable: true })
  effective_date: Date;

  @Column({ type: 'date', nullable: true })
  expiration_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  product_id: string;

  @ManyToOne(() => Product, { nullable: true })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'jsonb', nullable: true })
  requirements: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  test_methods: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  acceptance_criteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  sampling_plans: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => QualityStandardRevision, (rev) => rev.standard)
  revisions: QualityStandardRevision[];
}

@Entity('qm_quality_standard_revisions')
@Index(['standard_id', 'version'])
export class QualityStandardRevision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  standard_id: string;

  @ManyToOne(() => QualityStandard, (s) => s.revisions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'standard_id' })
  standard: QualityStandard;

  @Column({ type: 'varchar', length: 100 })
  version: string;

  @Column({ type: 'text', nullable: true })
  change_summary: string;

  @Column({ type: 'jsonb', nullable: true })
  changes: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'date' })
  effective_date: Date;

  @CreateDateColumn()
  created_at: Date;
}

export enum GageType {
  CALIPER = 'caliper',
  MICROMETER = 'micrometer',
  HEIGHT_GAGE = 'height_gage',
  DEPTH_GAGE = 'depth_gage',
  BORE_GAGE = 'bore_gage',
  THREAD_GAGE = 'thread_gage',
  PLUG_GAGE = 'plug_gage',
  RING_GAGE = 'ring_gage',
  SURFACE_PLATE = 'surface_plate',
  CMM = 'cmm',
  VISION_SYSTEM = 'vision_system',
  SCALE = 'scale',
  TORQUE_WRENCH = 'torque_wrench',
  PRESSURE_GAGE = 'pressure_gage',
  TEMPERATURE_PROBE = 'temperature_probe',
  MULTIMETER = 'multimeter',
  OSCILLOSCOPE = 'oscilloscope',
  SPECTROMETER = 'spectrometer',
  HARDNESS_TESTER = 'hardness_tester',
  IMPACT_TESTER = 'impact_tester',
  TENSILE_TESTER = 'tensile_tester',
  CUSTOM = 'custom',
}

export enum GageStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  CALIBRATION_DUE = 'calibration_due',
  CALIBRATION_OVERDUE = 'calibration_overdue',
  OUT_OF_SERVICE = 'out_of_service',
  LOST = 'lost',
  DISPOSED = 'disposed',
}

@Entity('qm_gages')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'gage_type'])
@Index(['organization_id', 'asset_number'])
@Index(['organization_id', 'next_calibration_date'])
@Index(['asset_number', 'organization_id'], { unique: true })
export class Gage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  asset_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: GageType })
  gage_type: GageType;

  @Column({ type: 'enum', enum: GageStatus, default: GageStatus.ACTIVE })
  status: GageStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  manufacturer: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  model_number: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  serial_number: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  range_min: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  range_max: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  resolution: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  accuracy: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'int', default: 12 })
  calibration_frequency_months: number;

  @Column({ type: 'date', nullable: true })
  last_calibration_date: Date;

  @Column({ type: 'date', nullable: true })
  @Index()
  next_calibration_date: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  calibrated_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'calibrated_by_id' })
  calibrated_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  calibration_vendor_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  calibration_certificate_number: string;

  @Column({ type: 'jsonb', nullable: true })
  calibration_results: Record<string, any>;

  @Column({ type: 'boolean', default: true })
  is_traceable: boolean;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  location_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  location_description: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  custodian_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'custodian_id' })
  custodian: User;

  @Column({ type: 'jsonb', nullable: true })
  specifications: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => GageCalibration, (cal) => cal.gage)
  calibrations: GageCalibration[];

  get is_overdue(): boolean {
    if (!this.next_calibration_date) return false;
    return new Date() > new Date(this.next_calibration_date);
  }

  get days_until_calibration(): number | null {
    if (!this.next_calibration_date) return null;
    const diffTime = new Date(this.next_calibration_date).getTime() - new Date().getTime();
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  }
}

@Entity('qm_gage_calibrations')
@Index(['gage_id', 'calibration_date'])
@Index(['organization_id', 'calibration_date'])
export class GageCalibration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  @Index()
  gage_id: string;

  @ManyToOne(() => Gage, (g) => g.calibrations)
  @JoinColumn({ name: 'gage_id' })
  gage: Gage;

  @Column({ type: 'date' })
  calibration_date: Date;

  @Column({ type: 'enum', enum: ['PASS', 'FAIL', 'ADJUSTED', 'OUT_OF_TOLERANCE'], default: 'PASS' })
  result: string;

  @Column({ type: 'jsonb', nullable: true })
  as_found_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  as_left_data: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  performed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'performed_by_id' })
  performed_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  vendor_id: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  certificate_number: string;

  @Column({ type: 'decimal', precision: 18, scale: 4, default: 0 })
  cost: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;
}

export enum CapabilityStudyStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

@Entity('qm_capability_studies')
@Index(['organization_id', 'product_id', 'status'])
@Index(['organization_id', 'status'])
@Index(['study_number', 'organization_id'], { unique: true })
export class CapabilityStudy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  study_number: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: CapabilityStudyStatus, default: CapabilityStudyStatus.PLANNED })
  status: CapabilityStudyStatus;

  @Column({ type: 'uuid' })
  @Index()
  product_id: string;

  @ManyToOne(() => Product)
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'varchar', length: 100, nullable: true })
  product_variant_id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  characteristic_id: string;

  @Column({ type: 'varchar', length: 255 })
  characteristic_name: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  unit_of_measure: string;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  target_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  lower_spec_limit: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  upper_spec_limit: number;

  @Column({ type: 'int', default: 30 })
  sample_size: number;

  @Column({ type: 'int', default: 0 })
  actual_sample_size: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  mean: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  standard_deviation: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  cp: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  cpk: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  pp: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  ppk: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  min_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  max_value: number;

  @Column({ type: 'decimal', precision: 18, scale: 6, nullable: true })
  range: number;

  @Column({ type: 'jsonb', nullable: true })
  data_points: number[];

  @Column({ type: 'jsonb', nullable: true })
  histogram_data: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  control_chart_data: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  interpretation: string;

  @Column({ type: 'text', nullable: true })
  recommendations: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  performed_by_id: string

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'performed_by_id' })
  performed_by: User;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  reviewed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewed_by: User;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  approved_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'approved_by_id' })
  approved_by: User;

  @Column({ type: 'timestamp', nullable: true })
  approved_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  get is_capable(): boolean {
    return this.cpk !== null && this.cpk >= 1.33;
  }

  get performance_level(): string {
    if (this.cpk === null) return 'Unknown';
    if (this.cpk >= 2.0) return 'Six Sigma';
    if (this.cpk >= 1.67) return 'Excellent';
    if (this.cpk >= 1.33) return 'Capable';
    if (this.cpk >= 1.0) return 'Marginal';
    return 'Incapable';
  }
}
