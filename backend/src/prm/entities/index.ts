import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type PartnerTier = 'bronze' | 'silver' | 'gold' | 'platinum';
export type PartnerStatus = 'prospect' | 'active' | 'suspended' | 'terminated';
export type PartnerClassification =
  | 'reseller'
  | 'distributor'
  | 'system_integrator'
  | 'value_added_reseller'
  | 'referral_partner'
  | 'consultant';
export type DealStatus =
  | 'registered'
  | 'accepted'
  | 'rejected'
  | 'in_pipeline'
  | 'won'
  | 'lost'
  | 'expired';
export type MdfProgramStatus = 'draft' | 'active' | 'suspended' | 'closed';
export type MdfClaimStatus =
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'paid'
  | 'clawed_back';
export type CertificationStatus =
  | 'pending'
  | 'certified'
  | 'expired'
  | 'revoked';
export type LeadStatus =
  | 'new'
  | 'assigned'
  | 'contacted'
  | 'qualified'
  | 'converted'
  | 'rejected';

/**
 * A channel partner organization registered in the indirect sales program.
 * Tenant-scoped; every partner belongs to exactly one organization.
 */
@Entity('prm_partners')
@Index(['organizationId'])
@Index(['organizationId', 'partnerCode'], { unique: true })
@Index(['organizationId', 'tier', 'status'])
@Index(['organizationId', 'classification'])
export class PrmPartner {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  partnerCode!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 30 })
  classification!: PartnerClassification;

  @Column({ type: 'varchar', length: 20, default: 'bronze' })
  tier!: PartnerTier;

  @Column({ type: 'varchar', length: 20, default: 'prospect' })
  status!: PartnerStatus;

  @Column({ length: 200, nullable: true })
  contactName?: string | null;

  @Column({ length: 200, nullable: true })
  contactEmail?: string | null;

  @Column({ length: 50, nullable: true })
  contactPhone?: string | null;

  @Column({ type: 'text', nullable: true })
  address?: string | null;

  @Column({ length: 50, nullable: true })
  city?: string | null;

  @Column({ length: 50, nullable: true })
  state?: string | null;

  @Column({ length: 20, nullable: true })
  postalCode?: string | null;

  @Column({ length: 50, nullable: true })
  country?: string | null;

  @Column({ type: 'text', nullable: true })
  website?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'total_registered_deals', type: 'int', default: 0 })
  totalRegisteredDeals!: number;

  @Column({ name: 'total_won_deals', type: 'int', default: 0 })
  totalWonDeals!: number;

  @Column({ name: 'registered_pipeline_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  registeredPipelineValue!: number;

  @Column({ name: 'won_pipeline_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  wonPipelineValue!: number;

  @Column({ name: 'score', type: 'decimal', precision: 5, scale: 2, default: 0 })
  score!: number;

  @Column({ name: 'certified_at', type: 'timestamptz', nullable: true })
  certifiedAt?: Date | null;

  /** True when the partner holds at least one certification in `certified` state. */
  @Column({ default: false })
  certified!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * A deal registered by a partner. Deal registration protects a partner-sourced
 * lead from channel conflict for a configurable protection window.
 */
@Entity('prm_deal_registrations')
@Index(['organizationId'])
@Index(['organizationId', 'partnerId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'dealCode'], { unique: true })
export class PrmDealRegistration {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @Column({ length: 40 })
  dealCode!: string;

  @Column({ length: 200 })
  dealName!: string;

  @Column({ length: 200, nullable: true })
  accountName?: string | null;

  @Column({ length: 200, nullable: true })
  contactName?: string | null;

  @Column({ length: 200, nullable: true })
  contactEmail?: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  estimatedValue!: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  estimatedMarginPct!: number;

  @Column({ type: 'varchar', length: 20 })
  status!: DealStatus;

  @Column({ type: Date, nullable: true })
  registeredOn?: Date | null;

  @Column({ type: Date, nullable: true })
  protectionExpiresOn?: Date | null;

  @Column({ type: Date, nullable: true })
  expectedCloseOn?: Date | null;

  @Column({ type: 'text', nullable: true })
  products?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @Column({ name: 'partner_program_id', type: 'uuid', nullable: true })
  partnerProgramId?: string | null;

  @Column({ name: 'actual_value', type: 'decimal', precision: 18, scale: 2, default: 0 })
  actualValue!: number;

  @Column({ name: 'commission_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  commissionAmount!: number;

  @Column({ name: 'commission_paid', default: false })
  commissionPaid!: boolean;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason?: string | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt?: Date | null;

  @Column({ name: 'crm_opportunity_id', length: 100, nullable: true })
  crmOpportunityId?: string | null;

  @Column({ name: 'protected_by_user_id', length: 100, nullable: true })
  protectedByUserId?: string | null;

  @Column({ name: 'accepted_by_user_id', length: 100, nullable: true })
  acceptedByUserId?: string | null;

  @Column({ name: 'crm_opportunity_id', length: 100, nullable: true })
  crmOpportunityId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * A Market Development Fund (MDF) program that allocates budget to partners
 * for co-marketing, events, training and demand generation.
 */
@Entity('prm_mdf_programs')
@Index(['organizationId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'programCode'], { unique: true })
export class PrmMdfProgram {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  programCode!: string;

  @Column({ length: 200 })
  name!: String;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  totalBudget!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  allocatedBudget!: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  spentBudget!: number;

  @Column({ type: Date, nullable: true })
  startsOn?: Date | null;

  @Column({ type: Date, nullable: true })
  endsOn?: Date | null;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: MdfProgramStatus;

  @Column({ type: 'text', nullable: true })
  eligibleTiers?: string | null;

  @Column({ type: 'text', nullable: true })
  eligibleClassifications?: string | null;

  @Column({ type: 'text', nullable: true })
  allowedActivities?: string | null;

  @Column({ name: 'max_claim_per_partner', type: 'decimal', precision: 18, scale: 2, nullable: true })
  maxClaimPerPartner?: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * A partner claim against an MDF program, with supporting evidence and an
 * approval/settlement lifecycle.
 */
@Entity('prm_mdf_claims')
@Index(['organizationId'])
@Index(['organizationId', 'partnerId'])
@Index(['organizationId', 'programId'])
@Index(['organizationId', 'status'])
export class PrmMdfClaim {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @Column({ name: 'program_id', type: 'uuid' })
  programId!: string;

  @Column({ length: 40 })
  claimCode!: string;

  @Column({ length: 200 })
  activityName!: string;

  @Column({ type: 'text', nullable: true })
  activityDescription?: string | null;

  @Column({ type: Date, nullable: true })
  activityDate?: Date | null;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  claimAmount!: number;

  @Column({ type: 'varchar', length: 20, default: 'submitted' })
  status!: MdfClaimStatus;

  @Column({ type: 'text', nullable: true })
  supportingEvidence?: string | null;

  @Column({ name: 'reviewed_by_user_id', length: 100, nullable: true })
  reviewedByUserId?: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamptz', nullable: true })
  reviewedAt?: Date | null;

  @Column({ type: 'text', nullable: true })
  reviewNotes?: string | null;

  @Column({ name: 'paid_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  paidAmount!: number;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * A partner certification (product, sales, technical) with expiry tracking.
 */
@Entity('prm_partner_certifications')
@Index(['organizationId'])
@Index(['organizationId', 'partnerId'])
@Index(['organizationId', 'status'])
@Index(['organizationId', 'expiresOn'])
export class PrmPartnerCertification {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @Column({ length: 100 })
  certificationName!: string;

  @Column({ length: 100, nullable: true })
  certificationType?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status!: CertificationStatus;

  @Column({ type: Date, nullable: true })
  certifiedOn?: Date | null;

  @Column({ type: Date, nullable: true })
  expiresOn?: Date | null;

  @Column({ length: 200, nullable: true })
  certificateNumber?: string | null;

  @Column({ type: 'text', nullable: true })
  evidenceUrl?: string | null;

  @Column({ name: 'assessed_by_user_id', length: 100, nullable: true })
  assessedByUserId?: string | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * A lead distributed (round-robin or rules-based) to a partner for follow-up.
 */
@Entity('prm_lead_distributions')
@Index(['organizationId'])
@Index(['organizationId', 'partnerId'])
@Index(['organizationId', 'status'])
export class PrmLeadDistribution {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @Column({ length: 40 })
  leadCode!: string;

  @Column({ length: 200 })
  source!: string;

  @Column({ length: 200, nullable: true })
  accountName?: string | null;

  @Column({ length: 200, nullable: true })
  contactName?: string | null;

  @Column({ length: 200, nullable: true })
  contactEmail?: string | null;

  @Column({ length: 100, nullable: true })
  industry?: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  estimatedValue?: number | null;

  @Column({ type: 'varchar', length: 20, default: 'new' })
  status!: LeadStatus;

  @Column({ type: Date, nullable: true })
  assignedOn?: Date | null;

  @Column({ type: Date, nullable: true })
  contactedOn?: Date | null;

  @Column({ type: Date, nullable: true })
  convertedOn?: Date | null;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/**
 * Append-only event timeline for PRM entities.
 */
@Entity('prm_events')
@Index(['organizationId'])
@Index(['organizationId', 'entityType', 'entityId'])
export class PrmEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 60 })
  entityType!: string;

  @Column({ type: 'uuid' })
  entityId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_user_id', length: 100, nullable: true })
  actorUserId?: string | null;
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
