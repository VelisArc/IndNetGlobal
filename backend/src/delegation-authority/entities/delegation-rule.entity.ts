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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum DelegationRuleType {
  APPROVAL_LIMIT = 'approval_limit',
  PURCHASE_ORDER = 'purchase_order',
  INVOICE_PAYMENT = 'invoice_payment',
  CONTRACT_SIGNING = 'contract_signing',
  BUDGET_TRANSFER = 'budget_transfer',
  EXPENSE_REIMBURSEMENT = 'expense_reimbursement',
  VENDOR_ONBOARDING = 'vendor_onboarding',
  DISCOUNT_APPROVAL = 'discount_approval',
  REFUND_APPROVAL = 'refund_adjustment',
}

export enum DelegationRuleStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ARCHIVED = 'archived',
}

export enum DelegationScope {
  GLOBAL = 'global',
  REGION = 'region',
  COUNTRY = 'country',
  BUSINESS_UNIT = 'business_unit',
  DEPARTMENT = 'department',
  COST_CENTER = 'cost_center',
}

@Entity('delegation_rules')
@Index(['organizationId', 'ruleCode'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'ruleType'])
@Index(['organizationId', 'scope'])
@Index(['organizationId', 'effectiveFrom'])
@Index(['organizationId', 'effectiveTo'])
export class DelegationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column()
  ruleCode: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: DelegationRuleType })
  @Index()
  ruleType: DelegationRuleType;

  @Column({ type: 'enum', enum: DelegationRuleStatus, default: DelegationRuleStatus.DRAFT })
  @Index()
  status: DelegationRuleStatus;

  @Column({ type: 'enum', enum: DelegationScope, default: DelegationScope.BUSINESS_UNIT })
  @Index()
  scope: DelegationScope;

  @Column({ type: 'varchar', nullable: true })
  @Index()
  scopeValue: string;

  @Column({ type: 'uuid' })
  @Index()
  delegatorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'delegatorId' })
  delegator: User;

  @Column({ type: 'uuid', nullable: true })
  delegateeId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'delegateeId' })
  delegatee: User;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  approvalLimitAmount: number;

  @Column({ type: 'text', default: 'INR' })
  currency: string;

  @Column({ type: 'boolean', default: false })
  requiresSecondaryApproval: boolean;

  @Column({ type: 'int', default: 0 })
  secondaryApprovalLimitAmount: number;

  @Column({ type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  @Index()
  effectiveFrom: Date;

  @Column({ type: 'timestamptz', nullable: true })
  @Index()
  effectiveTo: Date;

  @Column({ type: 'text', nullable: true })
  conditions: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'updatedById' })
  updatedBy: User;
}
