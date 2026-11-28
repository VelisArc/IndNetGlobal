import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { CertificationEntity } from './certification.entity';
import { DiversityMetricEntity } from './diversity-metric.entity';
import { SpendAnalysisEntity } from './spend-analysis.entity';

export enum DiversityCategory {
  MINORITY_OWNED = 'minority_owned',
  WOMEN_OWNED = 'women_owned',
  VETERAN_OWNED = 'veteran_owned',
  LGBT_OWNED = 'lgbt_owned',
  DISABLED_OWNED = 'disabled_owned',
  SMALL_BUSINESS = 'small_business',
  HUBZONE = 'hubzone',
  SDVOSB = 'sdvosb', // Service-Disabled Veteran-Owned Small Business
  WOSB = 'wosb', // Women-Owned Small Business
  EDWOSB = 'edwosb', // Economically Disadvantaged Women-Owned Small Business
  VOSB = 'vosb', // Veteran-Owned Small Business
  SDB = 'sdb', // Small Disadvantaged Business
  ALASKAN_NATIVE = 'alaskan_native',
  NATIVE_HAWAIIAN = 'native_hawaiian',
  TRIBAL = 'tribal',
  OTHER = 'other',
}

export enum CertificationStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  PENDING = 'pending',
  REVOKED = 'revoked',
  SUSPENDED = 'suspended',
  DENIED = 'denied',
}

@Entity('supplier_diversity_profiles')
@Index(['organization_id'], { unique: true })
@Index(['diversity_categories'])
@Index(['certification_status'])
export class SupplierDiversityProfileEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', unique: true })
  organization_id: string;

  @Column({ type: 'jsonb', default: [] })
  diversity_categories: DiversityCategory[];

  @Column({ type: 'jsonb', nullable: true })
  ownership_details: {
    minority_ownership_percent?: number;
    women_ownership_percent?: number;
    veteran_ownership_percent?: number;
    lgbt_ownership_percent?: number;
    disabled_ownership_percent?: number;
    ownership_structure?: 'sole_proprietorship' | 'partnership' | 'corporation' | 'llc' | 'other';
    control_verified: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  size_standards: {
    naics_code: string;
    annual_revenue_usd?: number;
    employee_count?: number;
    meets_sba_size_standard: boolean;
  };

  @Column({
    type: 'enum',
    enum: CertificationStatus,
    default: CertificationStatus.PENDING,
  })
  certification_status: CertificationStatus;

  @Column({ type: 'jsonb', nullable: true })
  certifications: Array<{
    category: DiversityCategory;
    certifying_body: string;
    certificate_number: string;
    issued_at: Date;
    expires_at: Date;
    status: CertificationStatus;
    document_url?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  location_data: {
    headquarters: { country: string; state: string; city: string; zip: string };
    hubzone_certified: boolean;
    hubzone_map_area?: string;
    operations_locations: Array<{ country: string; state: string; city: string }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  capabilities: {
    naics_codes: string[];
    psc_codes: string[];
    unspc_codes: string[];
    keywords: string[];
    past_performance: Array<{
      contract_number: string;
      agency: string;
      value_usd: number;
      period: { start: Date; end: Date };
      performance_rating: 'excellent' | 'good' | 'acceptable' | 'unsatisfactory';
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  socio_economic_data: {
    jobs_created: number;
    jobs_retained: number;
    average_wage_usd: number;
    benefits_provided: boolean;
    training_programs: string[];
    community_investment_usd: number;
  };

  @Column({ nullable: true })
  last_verified_at: Date;

  @Column({ type: 'uuid', nullable: true })
  verified_by: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => CertificationEntity, (c) => c.profile)
  certification_records: CertificationEntity[];

  @OneToMany(() => DiversityMetricEntity, (m) => m.profile)
  metrics: DiversityMetricEntity[];

  @OneToMany(() => SpendAnalysisEntity, (s) => s.profile)
  spend_analyses: SpendAnalysisEntity[];
}
