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
import { SupplierDiversityProfileEntity } from './supplier-diversity-profile.entity';

export enum CertifyingBody {
  NMSDC = 'nmsdc', // National Minority Supplier Development Council
  WBENC = 'wbenc', // Women's Business Enterprise National Council
  VETBIZ = 'vetbiz', // Veteran Business Certification
  NGLCC = 'nglcc', // National LGBT Chamber of Commerce
  USBLN = 'usbln', // US Business Leadership Network (Disability)
  SBA = 'sba', // Small Business Administration
  STATE = 'state', // State-level certification
  LOCAL = 'local', // Local government certification
  PRIVATE = 'private', // Private certification
  SELF = 'self', // Self-certification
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

export enum CertificationCategory {
  MBE = 'mbe', // Minority Business Enterprise
  WBE = 'wbe', // Women Business Enterprise
  VBE = 'vbe', // Veteran Business Enterprise
  SDVOSB = 'sdvosb',
  VOSB = 'vosb',
  WOSB = 'wosb',
  EDWOSB = 'edwosb',
  HUBZONE = 'hubzone',
  SDB = 'sdb',
  LGBTBE = 'lgbtbe',
  DOBE = 'dobe', // Disability-Owned Business Enterprise
  ACDBE = 'acdbe', // Airport Concession Disadvantaged Business Enterprise
  DBE = 'dbe', // Disadvantaged Business Enterprise
  SBE = 'sbe', // Small Business Enterprise
  OTHER = 'other',
}

@Entity('supplier_certifications')
@Index(['profile_id', 'status'])
@Index(['certifying_body', 'certificate_number'], { unique: true })
@Index(['category', 'status'])
@Index(['expires_at'])
export class CertificationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  profile_id: string;

  @ManyToOne(() => SupplierDiversityProfileEntity, (p) => p.certification_records, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'profile_id' })
  profile: SupplierDiversityProfileEntity;

  @Column({
    type: 'enum',
    enum: CertificationCategory,
  })
  category: CertificationCategory;

  @Column({
    type: 'enum',
    enum: CertifyingBody,
  })
  certifying_body: CertifyingBody;

  @Column({ length: 100 })
  certificate_number: string;

  @Column({ length: 200, nullable: true })
  certificate_name: string;

  @Column({ nullable: true })
  issued_at: Date;

  @Column({ nullable: true })
  expires_at: Date;

  @Column({
    type: 'enum',
    enum: CertificationStatus,
    default: CertificationStatus.PENDING,
  })
  status: CertificationStatus;

  @Column({ type: 'jsonb', nullable: true })
  scope: {
    naics_codes: string[];
    geographic_scope: 'national' | 'regional' | 'state' | 'local';
    products_services: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  verification: {
    verified_at: Date;
    verified_by: string;
    verification_method: 'document_review' | 'site_visit' | 'interview' | 'third_party_audit';
    documents_reviewed: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  renewal: {
    auto_renew: boolean;
    renewal_notice_days: number;
    last_renewal_date: Date;
    next_renewal_date: Date;
    renewal_fee_usd: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  compliance: {
    annual_reporting_required: boolean;
    last_report_date: Date;
    next_report_date: Date;
    compliance_status: 'compliant' | 'non_compliant' | 'pending';
  };

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}