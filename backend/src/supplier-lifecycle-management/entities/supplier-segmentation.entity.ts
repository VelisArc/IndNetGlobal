import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { SupplierLifecycle } from './supplier-lifecycle.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum SegmentationModel {
  KRALJIC = 'kraljic',
  TIER_BASED = 'tier_based',
  STRATEGIC_VALUE = 'strategic_value',
  RISK_BASED = 'risk_based',
  PERFORMANCE_BASED = 'performance_based',
  CUSTOM = 'custom',
}

export enum SegmentationStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  SUPERSEDED = 'superseded',
}

@Entity('supplier_segmentations')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'model'])
export class SupplierSegmentation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.segmentations)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ type: 'varchar', length: 50 })
  model: SegmentationModel;

  @Column({ length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', length: 50, default: SegmentationStatus.DRAFT })
  status: SegmentationStatus;

  @Column({ type: 'simple-json', nullable: true })
  segment: {
    name: string;
    code: string;
    description: string;
    criteria: any;
    color: string;
    icon: string;
    strategy: string;
    managementApproach: string;
    reviewFrequency: string;
    investmentLevel: string;
    riskTolerance: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  previousSegment: {
    name: string;
    code: string;
    changedAt: string;
    reason: string;
    changedBy: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  criteria: {
    spendThreshold?: number;
    criticalityScore?: number;
    riskScore?: number;
    performanceScore?: number;
    strategicValueScore?: number;
    innovationScore?: number;
    sustainabilityScore?: number;
    customFactors?: Record<string, any>;
  };

  @Column({ type: 'simple-json', nullable: true })
  segmentProfile: {
    typicalSpend?: number;
    typicalContractValue?: number;
    supplierCount?: number;
    avgRelationshipDuration?: number;
    commonCategories?: string[];
    commonRegions?: string[];
    keyCharacteristics?: string[];
  };

  @Column({ type: 'simple-json', nullable: true })
  managementStrategy: {
    engagementModel?: string;
    contractStrategy?: string;
    negotiationStrategy?: string;
    developmentApproach?: string;
    riskApproach?: string;
    innovationApproach?: string;
    reviewCadence?: string;
    escalationPath?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  transitionRules: Array<{
    fromSegment: string;
    toSegment: string;
    conditions: any;
    approvalRequired: boolean;
    autoTransition: boolean;
  }>;

  @Column({ type: 'simple-json', nullable: true })
  benchmarks: {
    segmentBenchmarks?: Record<string, number>;
    crossSegmentComparison?: any;
  };

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'ownerId' })
  owner: User;

  @Column({ type: 'simple-json', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'createdById' })
  createdBy: User;
}
