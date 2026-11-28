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
import { SupplierProfile } from '../../public-profile/entities/supplier-profile.entity';
import { CompanyProfile } from '../../public-profile/entities/company-profile.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum VerificationType {
  BUSINESS_REGISTRATION = 'business_registration',
  TAX_REGISTRATION = 'tax_registration',
  CERTIFICATION = 'certification',
  FINANCIAL_STABILITY = 'financial_stability',
  PRODUCTION_CAPABILITY = 'production_capability',
  QUALITY_SYSTEM = 'quality_system',
  SOCIAL_COMPLIANCE = 'social_compliance',
  ENVIRONMENTAL_COMPLIANCE = 'environmental_compliance',
}

export enum VerificationStatus {
  PENDING = 'pending',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
}

export enum VerificationLevel {
  BASIC = 'basic',
  STANDARD = 'standard',
  PREMIUM = 'premium',
  ENTERPRISE = 'enterprise',
}

@Entity('marketplace_verification_requests')
@Index(['supplier_id', 'status'])
@Index(['company_profile_id', 'status'])
@Index(['verification_type', 'status'])
@Index(['status', 'submitted_at'])
export class VerificationRequestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  supplier_id: string;

  @Column({ type: 'uuid', nullable: true })
  company_profile_id: string;

  @Column({
    type: 'enum',
    enum: VerificationType,
  })
  verification_type: VerificationType;

  @Column({
    type: 'enum',
    enum: VerificationLevel,
    default: VerificationLevel.STANDARD,
  })
  level: VerificationLevel;

  @Column({ type: 'jsonb', default: {} })
  documents: Record<string, any>;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({
    type: 'enum',
    enum: VerificationStatus,
    default: VerificationStatus.PENDING,
  })
  status: VerificationStatus;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'text', nullable: true })
  rejection_reason: string;

  @Column({ type: 'timestamp', nullable: true })
  expires_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  submitted_at: Date;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => SupplierProfile)
  @JoinColumn({ name: 'supplier_id' })
  supplier: SupplierProfile;

  @ManyToOne(() => CompanyProfile)
  @JoinColumn({ name: 'company_profile_id' })
  company_profile: CompanyProfile;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User;
}
