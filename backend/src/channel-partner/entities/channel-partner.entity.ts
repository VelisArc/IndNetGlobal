import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export type PartnerTier = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
export type PartnerClassification =
  | 'reseller'
  | 'distributor'
  | 'system_integrator'
  | 'referral_partner'
  | 'consultant'
  | 'affiliate'
  | 'oem';
export type PartnerStatus =
  | 'prospect'
  | 'active'
  | 'suspended'
  | 'terminated'
  | 'onboarding';

@Entity('channel_partners')
@Index(['organizationId'])
@Index(['partnerCode'], { unique: true })
export class ChannelPartner {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'partner_code', length: 32 })
  partnerCode!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ length: 200, nullable: true })
  legalName?: string;

  @Column({ type: 'varchar', length: 30, default: 'reseller' })
  classification!: PartnerClassification;

  @Column({ type: 'varchar', length: 20, default: 'bronze' })
  tier!: PartnerTier;

  @Column({ type: 'varchar', length: 20, default: 'prospect' })
  status!: PartnerStatus;

  @Column({ length: 200, nullable: true })
  contactName?: string;

  @Column({ length: 200, nullable: true })
  contactEmail?: string;

  @Column({ length: 50, nullable: true })
  contactPhone?: string;

  @Column({ type: 'text', nullable: true })
  address?: string;

  @Column({ length: 100, nullable: true })
  city?: string;

  @Column({ length: 100, nullable: true })
  state?: string;

  @Column({ length: 20, nullable: true })
  postalCode?: string;

  @Column({ length: 10, nullable: true })
  countryCode?: string;

  @Column({ name: 'tax_id', length: 50, nullable: true })
  taxId?: string;

  @Column({ name: 'website_url', length: 500, nullable: true })
  websiteUrl?: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ name: 'lifetime_revenue', type: 'decimal', precision: 12, scale: 2, default: 0 })
  lifetimeRevenue!: number;

  @Column({ name: 'lifetime_commission', type: 'decimal', precision: 12, scale: 2, default: 0 })
  lifetimeCommission!: number;

  @Column({ name: 'commission_rate', type: 'decimal', precision: 5, scale: 4, default: 0 })
  commissionRate!: number;

  @Column({ name: 'joined_at', type: Date, nullable: true })
  joinedAt?: Date;

  @Column({ name: 'tier_review_at', type: Date, nullable: true })
  tierReviewAt?: Date;

  @Column({ name: 'metadata', type: 'jsonb', default: '{}' })
  metadata?: string;

  @Column({ name: 'created_by', length: 100, nullable: true })
  createdById?: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization!: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  createdBy?: User;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
