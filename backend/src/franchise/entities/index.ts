import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type FranchiseeStatus = 'active' | 'suspended' | 'terminated';
export type RoyaltyStatus = 'open' | 'invoiced' | 'paid' | 'waived';
export type ComplianceStatus = 'compliant' | 'at_risk' | 'non_compliant';

/** A geographic region grouping franchise territories and targets. */
@Entity('franchise_regions')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
export class FranchiseRegion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 160 })
  name!: string;

  @Column({ name: 'target_revenue', type: 'decimal', precision: 16, scale: 2, default: 0 })
  targetRevenue!: number;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A franchisee operating a territory under a franchise agreement. */
@Entity('franchisees')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class Franchisee {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ name: 'region_id', type: 'uuid', nullable: true })
  regionId?: string | null;

  @Column({ length: 160, nullable: true })
  territory?: string | null;

  @Column({ name: 'initial_fee', type: 'decimal', precision: 16, scale: 2, default: 0 })
  initialFee!: number;

  @Column({ name: 'royalty_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  royaltyRatePct!: number;

  @Column({ name: 'marketing_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  marketingPct!: number;

  @Column({ name: 'signed_date', type: Date })
  signedDate!: string;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: FranchiseeStatus;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A royalty / fee assessment for a franchisee over a period. */
@Entity('franchise_royalties')
@Index(['organizationId'])
@Index(['organizationId', 'franchiseeId', 'period'], { unique: true })
@Index(['organizationId', 'status'])
export class FranchiseRoyalty {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'franchisee_id', type: 'uuid' })
  franchiseeId!: string;

  @Column({ length: 7 })
  period!: string;

  @Column({ name: 'gross_sales', type: 'decimal', precision: 16, scale: 2, default: 0 })
  grossSales!: number;

  @Column({ name: 'royalty_rate_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  royaltyRatePct!: number;

  @Column({ name: 'royalty_amount', type: 'decimal', precision: 16, scale: 2, default: 0 })
  royaltyAmount!: number;

  @Column({ name: 'marketing_amount', type: 'decimal', precision: 16, scale: 2, default: 0 })
  marketingAmount!: number;

  @Column({ name: 'total_due', type: 'decimal', precision: 16, scale: 2, default: 0 })
  totalDue!: number;

  @Column({ type: 'varchar', length: 20, default: 'open' })
  status!: RoyaltyStatus;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A compliance review for a franchisee across weighted areas. */
@Entity('franchise_compliance')
@Index(['organizationId'])
@Index(['organizationId', 'franchiseeId'])
export class FranchiseCompliance {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'franchisee_id', type: 'uuid' })
  franchiseeId!: string;

  @Column({ length: 120 })
  area!: string;

  @Column({ type: 'decimal', precision: 7, scale: 2, default: 0 })
  score!: number;

  @Column({ type: 'decimal', precision: 7, scale: 2, default: 1 })
  weight!: number;

  @Column({ name: 'reviewed_date', type: Date })
  reviewedDate!: string;

  @Column({ type: 'varchar', length: 20, default: 'compliant' })
  status!: ComplianceStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle events for regions, franchisees and royalties. */
@Entity('franchise_events')
@Index(['organizationId'])
@Index(['organizationId', 'franchiseeId'])
export class FranchiseEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'franchisee_id', type: 'uuid', nullable: true })
  franchiseeId?: string | null;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
