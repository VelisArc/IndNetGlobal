import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type JvStatus =
  | 'draft'
  | 'forming'
  | 'active'
  | 'diluted'
  | 'terminated'
  | 'liquidated'
  | 'winding_down'
  | 'closed';
export type ContributionType = 'cash' | 'asset' | 'loan' | 'guarantee';
/** 'declared' is the lifecycle step a distribution takes before it is paid. */
export type DistributionStatus = 'proposed' | 'declared' | 'approved' | 'paid';

/** A joint venture or strategic partnership entity. */
@Entity('jv_ventures')
@Index(['organizationId'])
@Index(['organizationId', 'code'], { unique: true })
@Index(['organizationId', 'status'])
export class JvVenture {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ length: 40 })
  code!: string;

  @Column({ length: 200 })
  name!: string;

  @Column({ type: 'varchar', length: 400, default: '' })
  purpose!: string;

  /** Business purpose recorded when the venture is formed. */
  @Column({ name: 'business_purpose', type: 'varchar', length: 400, nullable: true })
  businessPurpose?: string | null;

  /** Equity method used to consolidate the venture. */
  @Column({ name: 'accounting_method', type: 'varchar', length: 20, default: 'equity' })
  accountingMethod!: string;

  @Column({ length: 10, default: 'INR' })
  currency!: string;

  @Column({ name: 'formation_date', type: Date, nullable: true })
  formationDate!: string;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status!: JvStatus;

  @Column({ name: 'health_score', type: 'int', default: 0 })
  healthScore!: number;

  /** Total capital the partners have committed to the venture. */
  @Column({ name: 'committed_capital', type: 'decimal', precision: 18, scale: 2, default: 0 })
  committedCapital!: number;

  /** Undistributed earnings retained by the venture. */
  @Column({ name: 'retained_earnings', type: 'decimal', precision: 18, scale: 2, default: 0 })
  retainedEarnings!: number;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A partner in a venture with a capital account and ownership stake. */
@Entity('jv_partners')
@Index(['organizationId'])
@Index(['organizationId', 'ventureId'])
export class JvPartner {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'venture_id', type: 'uuid' })
  ventureId!: string;

  /** Alternate association used by the joint venture service layer. */
  @Column({ name: 'joint_venture_id', type: 'uuid', nullable: true })
  jointVentureId?: string | null;

  @Column({ name: 'partner_name', length: 200 })
  partnerName!: string;

  @Column({ name: 'partner_type', length: 20, default: 'corporate' })
  partnerType!: string;

  @Column({ name: 'ownership_pct', type: 'decimal', precision: 7, scale: 4, default: 0 })
  ownershipPct!: number;

  @Column({ name: 'contribution_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  contributionAmount!: number;

  @Column({ name: 'committed_capital', type: 'decimal', precision: 18, scale: 2, default: 0 })
  committedCapital!: number;

  @Column({ name: 'capital_account', type: 'decimal', precision: 18, scale: 2, default: 0 })
  capitalAccount!: number;

  @Column({ name: 'is_operating_partner', default: true })
  isOperatingPartner!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Capital contributed by a partner (cash, asset, loan or guarantee). */
@Entity('jv_contributions')
@Index(['organizationId'])
@Index(['organizationId', 'ventureId'])
@Index(['organizationId', 'partnerId'])
export class JvContribution {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'venture_id', type: 'uuid' })
  ventureId!: string;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  /** Alternate association used by the joint venture service layer. */
  @Column({ name: 'joint_venture_id', type: 'uuid', nullable: true })
  jointVentureId?: string | null;

  @Column({ name: 'contributed_on', type: Date })
  contributedOn!: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount!: number;

  /** 'equity' vs 'loan' classification used by the equity method calculation. */
  @Column({ type: 'varchar', length: 20, default: 'equity' })
  kind!: string;

  @Column({ type: 'varchar', length: 20, default: 'cash' })
  type!: ContributionType;

  @Column({ length: 160, nullable: true })
  reference?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** A profit distribution computed through the venture waterfall. */
@Entity('jv_distributions')
@Index(['organizationId'])
@Index(['organizationId', 'ventureId'])
@Index(['organizationId', 'status'])
export class JvDistribution {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'venture_id', type: 'uuid' })
  ventureId!: string;

  /** Alternate association used by the joint venture service layer. */
  @Column({ name: 'joint_venture_id', type: 'uuid', nullable: true })
  jointVentureId?: string | null;

  @Column({ length: 7 })
  period!: string;

  /** Total amount declared for distribution to the partners. */
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  amount!: number;

  @Column({ name: 'distributable_amount', type: 'decimal', precision: 18, scale: 2 })
  distributableAmount!: number;

  @Column({ name: 'allocated_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  allocatedAmount!: number;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  allocations!: { partner: string; amount: number }[];

  @Column({ type: 'varchar', length: 20, default: 'proposed' })
  status!: DistributionStatus;

  @Column({ name: 'paid_at', type: Date, nullable: true })
  paidAt?: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

/** Append-only lifecycle timeline for a venture. */
@Entity('jv_events')
@Index(['organizationId'])
@Index(['organizationId', 'ventureId'])
export class JvEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'organization_id', length: 100 })
  organizationId!: string;

  @Column({ name: 'venture_id', type: 'uuid' })
  ventureId!: string;

  @Column({ length: 80 })
  action!: string;

  @Column({ type: 'text', nullable: true })
  detail?: string | null;

  @Column({ name: 'actor_id', length: 100, nullable: true })
  actorId?: string | null;

  /** Alternate association used by the joint venture service layer. */
  @Column({ name: 'joint_venture_id', type: 'uuid', nullable: true })
  jointVentureId?: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

export {
  JvVenture as JointVenture,
  JvPartner as JointVenturePartner,
  JvContribution as JointVentureContribution,
  JvDistribution as JointVentureDistribution,
  JvEvent as JointVentureEvent,
};
