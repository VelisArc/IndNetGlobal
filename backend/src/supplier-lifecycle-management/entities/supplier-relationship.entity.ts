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

export enum RelationshipType {
  TRANSACTIONAL = 'transactional',
  COLLABORATIVE = 'collaborative',
  STRATEGIC = 'strategic',
  PARTNERSHIP = 'partnership',
  JOINT_VENTURE = 'joint_venture',
  ALLIANCE = 'alliance',
  OUTSOURCING = 'outsourcing',
  INSOURCING = 'insourcing',
}

export enum RelationshipStatus {
  ACTIVE = 'active',
  EVOLVING = 'evolving',
  STABLE = 'stable',
  DECLINING = 'declining',
  TERMINATING = 'terminating',
  ENDED = 'ended',
}

export enum EngagementLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  EXECUTIVE = 'executive',
}

@Entity('supplier_relationships')
@Index(['lifecycleId', 'status'])
@Index(['organizationId', 'type'])
export class SupplierRelationship {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ type: 'uuid' })
  lifecycleId: string;

  @ManyToOne(() => SupplierLifecycle, (lifecycle) => lifecycle.relationships)
  @JoinColumn({ name: 'lifecycleId' })
  lifecycle: SupplierLifecycle;

  @Column({ type: 'varchar', length: 50 })
  type: RelationshipType;

  @Column({ type: 'varchar', length: 50, default: RelationshipStatus.ACTIVE })
  status: RelationshipStatus;

  @Column({ type: 'varchar', length: 50, default: EngagementLevel.MEDIUM })
  engagementLevel: EngagementLevel;

  @Column({ type: Date, nullable: true })
  establishedDate: Date;

  @Column({ type: Date, nullable: true })
  lastReviewDate: Date;

  @Column({ type: Date, nullable: true })
  nextReviewDate: Date;

  @Column({ type: 'simple-json', nullable: true })
  governance: {
    model?: string;
    steeringCommittee?: Array<{ userId: string; role: string; organization: string }>;
    workingGroups?: Array<{ name: string; purpose: string; members: any[]; cadence: string }>;
    decisionRights?: Record<string, string>;
    escalationMatrix?: any[];
    meetingCadence?: string;
    meetingFormat?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  communication: {
    channels?: string[];
    frequency?: string;
    languages?: string[];
    primaryContacts?: Record<string, any>;
    escalationPath?: any[];
    qbrSchedule?: Array<{ date: string; agenda: string[]; attendees: string[]; outcomes: string[] }>;
    lastQBR?: string;
    nextQBR?: string;
  };

  @Column({ type: 'simple-json', nullable: true })
  jointInitiatives: Array<{
    id: string;
    name: string;
    type: string;
    description: string;
    startDate: string;
    endDate?: string;
    status: string;
    investment: number;
    expectedOutcome: string;
    actualOutcome: string;
    owners: any[];
  }>;

  @Column({ type: 'simple-json', nullable: true })
  sharedResources: {
    technology?: any[];
    facilities?: any[];
    personnel?: any[];
    data?: any[];
    intellectualProperty?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  riskSharing: {
    model?: string;
    agreements?: any[];
    insurance?: any;
    contingencies?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  valueCreation: {
    revenueGenerated?: number;
    costSavings?: number;
    innovationValue?: number;
    marketAccess?: any;
    capabilityBuilding?: any;
  };

  @Column({ type: 'simple-json', nullable: true })
  alignment: {
    strategicAlignment?: number;
    culturalFit?: number;
    operationalAlignment?: number;
    technologyAlignment?: number;
    gaps?: string[];
    improvementActions?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  contractFramework: {
    masterAgreementId?: string;
    activeContracts?: number;
    totalValue?: number;
    keyTerms?: any;
    renewalPipeline?: any[];
  };

  @Column({ type: 'simple-json', nullable: true })
  exitStrategy: {
    defined: boolean;
    triggerEvents?: string[];
    transitionPlan?: any[];
    assetRecovery?: any;
    ipProtection?: any;
    noticePeriod?: number;
  };

  @Column({ type: 'simple-json', nullable: true })
  healthIndicators: {
    trustScore?: number;
    satisfactionScore?: number;
    commitmentLevel?: number;
    conflictFrequency?: number;
    resolutionEffectiveness?: number;
    lastSurveyDate?: string;
  };

  @Column({ type: 'uuid', nullable: true })
  relationshipManagerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'relationshipManagerId' })
  relationshipManager: User;

  @Column({ type: 'uuid', nullable: true })
  executiveSponsorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'executiveSponsorId' })
  executiveSponsor: User;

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
