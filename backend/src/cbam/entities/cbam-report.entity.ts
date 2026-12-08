import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const CBAM_GOODS_CATEGORY = [
  'cement',
  'iron_steel',
  'aluminium',
  'fertilizers',
  'hydrogen',
  'electricity',
] as const;
export type CbamGoodsCategory = (typeof CBAM_GOODS_CATEGORY)[number];

export const CBAM_REPORTING_STATUS = [
  'draft',
  'submitted',
  'verified',
  'rejected',
  'archived',
] as const;
export type CbamReportingStatus = (typeof CBAM_REPORTING_STATUS)[number];

export interface CbamEmissionData {
  source: string;
  emission_factor: number;
  quantity: number;
  unit: string;
  co2e_tonnes: number;
}

export interface CbamInstallation {
  installation_id: string;
  name: string;
  country_code: string;
  goods_category: CbamGoodsCategory;
  production_quantity?: number;
  direct_emissions_tonnes_co2e?: number;
  indirect_emissions_tonnes_co2e?: number;
}

@Entity('cbam_reports')
@Index('IDX_cbam_reports_org_status', ['organization_id', 'status'])
@Index('IDX_cbam_reports_org_period', ['organization_id', 'reporting_period'])
export class CbamReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organization_id: string;

  @Column({ length: 200 })
  report_name: string;

  @Column({ type: 'varchar', length: 60 })
  reporting_period: string;

  @Column({ type: 'varchar', length: 32, default: 'draft' })
  status: CbamReportingStatus;

  @Column({ type: 'simple-json', default: '[]' })
  installations: CbamInstallation[];

  @Column({ type: 'simple-json', default: '[]' })
  embedded_emissions: CbamEmissionData[];

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  total_direct_emissions_tonnes_co2e: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  total_indirect_emissions_tonnes_co2e: number;

  @Column({ type: 'decimal', precision: 18, scale: 3, default: 0 })
  total_embedded_emissions_tonnes_co2e: number;

  @Column({ type: 'simple-json', default: '[]' })
  cbam_goods_imported: Array<{
    goods_category: CbamGoodsCategory;
    cn_code: string;
    quantity_tonnes: number;
    origin_country: string;
    embedded_emissions_tonnes_co2e: number;
  }>;

  @Column({ type: 'text', nullable: true })
  verification_body: string | null;

  @Column({ type: Date, nullable: true })
  verified_at: string | null;

  @Column({ type: Date, nullable: true })
  submitted_at: string | null;

  @Column({ nullable: true })
  submitted_by: string | null;

  @Column({ nullable: true })
  created_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
