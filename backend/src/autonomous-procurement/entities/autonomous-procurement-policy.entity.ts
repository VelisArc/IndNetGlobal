import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ProcurementAutomationLevel {
  MANUAL = 'manual',
  ASSISTED = 'assisted',
  SEMI_AUTONOMOUS = 'semi_autonomous',
  FULLY_AUTONOMOUS = 'fully_autonomous',
}

export enum ProcurementPolicyStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  PAUSED = 'paused',
  ARCHIVED = 'archived',
}

export enum SpendingAuthorityTier {
  TIER_1 = 'tier_1', // Up to $10K
  TIER_2 = 'tier_2', // $10K - $50K
  TIER_3 = 'tier_3', // $50K - $250K
  TIER_4 = 'tier_4', // $250K - $1M
  TIER_5 = 'tier_5', // Above $1M
}

@Entity('autonomous_procurement_policies')
@Index(['organizationId', 'status'])
@Index(['categoryId', 'automationLevel'])
export class AutonomousProcurementPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'uuid', nullable: true })
  categoryId: string;

  @Column({
    type: 'enum',
    enum: ProcurementAutomationLevel,
    default: ProcurementAutomationLevel.ASSISTED,
  })
  automationLevel: ProcurementAutomationLevel;

  @Column({
    type: 'enum',
    enum: ProcurementPolicyStatus,
    default: ProcurementPolicyStatus.DRAFT,
  })
  status: ProcurementPolicyStatus;

  @Column({ type: 'jsonb', default: {} })
  spendingLimits: {
    perTransaction: number;
    daily: number;
    monthly: number;
    annually: number;
    currency: string;
  };

  @Column({
    type: 'enum',
    enum: SpendingAuthorityTier,
    default: SpendingAuthorityTier.TIER_1,
  })
  authorityTier: SpendingAuthorityTier;

  @Column({ type: 'jsonb', default: {} })
  approvedSuppliers: string[];

  @Column({ type: 'jsonb', default: {} })
  blockedSuppliers: string[];

  @Column({ type: 'jsonb', default: {} })
  preferredCategories: string[];

  @Column({ type: 'jsonb', default: {} })
  excludedCategories: string[];

  @Column({ type: 'jsonb', default: {} })
  approvalRules: {
    requireApprovalAbove: number;
    approvers: string[];
    escalationPath: string[];
    autoApproveThreshold: number;
  };

  @Column({ type: 'jsonb', default: {} })
  riskControls: {
    maxSingleSupplierConcentration: number;
    requireCompetitiveBidsAbove: number;
    blockedRegions: string[];
    requireComplianceChecks: boolean;
    sanctionsScreening: boolean;
  };

  @Column({ type: 'jsonb', default: {} })
  aiConfiguration: {
    confidenceThreshold: number;
    enablePredictiveSourcing: boolean;
    enableDynamicPricing: boolean;
    enableSupplierDiscovery: boolean;
    learningMode: boolean;
  };

  @Column({ type: 'jsonb', default: {} })
  integrationSettings: {
    erpSyncEnabled: boolean;
    p2pIntegrationEnabled: boolean;
    contractAutoLinking: boolean;
    budgetValidationEnabled: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  scheduleConfig: {
    frequency: string;
    timeWindow: { start: string; end: string };
    timezone: string;
    businessDaysOnly: boolean;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  lastExecutedAt: Date;

  @Column({ type: 'int', default: 0 })
  executionCount: number;

  @Column({ type: 'int', default: 0 })
  successfulExecutions: number;

  @Column({ type: 'int', default: 0 })
  failedExecutions: number;
}