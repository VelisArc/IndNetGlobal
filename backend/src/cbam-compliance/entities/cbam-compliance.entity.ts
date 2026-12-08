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

export enum CbamGoodsCategory {
  CEMENT = 'cement',
  ELECTRICITY = 'electricity',
  FERTILIZER = 'fertilizer',
  IRON_STEEL = 'iron_steel',
  ALUMINIUM = 'aluminium',
  HYDROGEN = 'hydrogen',
}

export enum CbamReportStatus {
  DRAFT = 'draft',
  SUBMITTED = 'submitted',
  CORRECTED = 'corrected',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
}

export enum CbamEmissionSource {
  DIRECT = 'direct',
  INDIRECT = 'indirect',
}

export interface CbamEmbeddedEmission {
  source: CbamEmissionSource;
  activity: string;
  quantity: number;
  unit: string;
  emission_factor: number;
  co2e_tonnes: number;
  default_value_used: boolean;
  measured_value_used: boolean;
}

export interface CbamInstallation {
  installation_id: string;
  name: string;
  address: string;
  country_code: string;
  goods_category: CbamGoodsCategory;
}

@Entity('cbam_reports')
@Index(['organization_id', 'status'])
@Index(['organization_id', 'reporting_period'])
@Index(['organization_id', 'goods_category'])
export class CbamReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 64 })
  report_reference: string;

  @Column({ length: 20 })
  reporting_period: string; // YYYY-MM

  @Column({ type: 'simple-enum', enum: CbamGoodsCategory })
  goods_category: CbamGoodsCategory;

  @Column({ type: 'simple-enum', enum: CbamReportStatus, default: CbamReportStatus.DRAFT })
  status: CbamReportStatus;

  @Column({ type: 'simple-json', nullable: true })
  installations: CbamInstallation[];

  @Column({ type: 'simple-json', nullable: true })
  embedded_emissions: CbamEmbeddedEmission[];

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  total_co2e_tonnes: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  direct_emissions_tonnes: number;

  @Column({ type: 'decimal', precision: 14, scale: 4, default: 0 })
  indirect_emissions_tonnes: number;

  @Column({ type: 'simple-json', nullable: true })
  default_emission_factors_used: Record<string, number>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  data_quality_share: number;

  @Column({ type: 'text', nullable: true })
  submission_id: string;

  @Column({ type: 'timestamptz', nullable: true })
  submitted_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  accepted_at: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'text', nullable: true })
  correction_notes: string;

  @OneToMany(() => CbamEmissionMeasurement, (m) => m.report)
  measurements: CbamEmissionMeasurement[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('cbam_emission_measurements')
@Index(['organization_id', 'report_id'])
@Index(['organization_id', 'goods_category'])
@Index(['report_id', 'measurement_date'])
export class CbamEmissionMeasurement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  report_id: string;

  @ManyToOne(() => CbamReport, (r) => r.measurements, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'report_id' })
  report: CbamReport;

  @Column({ type: 'simple-enum', enum: CbamGoodsCategory })
  goods_category: CbamGoodsCategory;

  @Column({ type: 'simple-enum', enum: CbamEmissionSource })
  source: CbamEmissionSource;

  @Column({ type: 'varchar', length: 128 })
  installation_id: string;

  @Column({ type: 'timestamptz' })
  measurement_date: Date;

  @Column({ type: 'decimal', precision: 14, scale: 4 })
  quantity: number;

  @Column({ length: 32 })
  unit: string;

  @Column({ type: 'decimal', precision: 10, scale: 6 })
  emission_factor: number;

  @Column({ type: 'decimal', precision: 14, scale: 4 })
  co2e_tonnes: number;

  @Column({ default: false })
  default_value_used: boolean;

  @Column({ default: false })
  measured_value_used: boolean;

  @Column({ type: 'text', nullable: true })
  measurement_method: string;

  @Column({ type: 'simple-json', nullable: true })
  supporting_documents: string[];

  @CreateDateColumn()
  created_at: Date;
}

@Entity('cbam_supplier_declarations')
@Index(['organization_id', 'supplier_id'])
@Index(['organization_id', 'goods_category'])
export class CbamSupplierDeclaration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @Column({ length: 255 })
  supplier_name: string;

  @Column({ type: 'simple-enum', enum: CbamGoodsCategory })
  goods_category: CbamGoodsCategory;

  @Column({ type: 'decimal', precision: 14, scale: 4 })
  embedded_emissions_tonnes_per_tonne: number;

  @Column({ length: 32 })
  unit: string;

  @Column({ type: 'text', nullable: true })
  declaration_reference: string;

  @Column({ type: 'timestamptz' })
  valid_from: Date;

  @Column({ type: 'timestamptz', nullable: true })
  valid_until: Date;

  @Column({ type: 'simple-json', nullable: true })
  supporting_documents: string[];

  @Column({ default: true })
  active: boolean;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
