import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

export enum CollaborationType {
  JOINT_INNOVATION = 'joint_innovation',
  CO_DEVELOPMENT = 'co_development',
  VENDOR_MANAGED_INVENTORY = 'vendor_managed_inventory',
  CONSIGNMENT = 'consignment',
  STRATEGIC_PARTNERSHIP = 'strategic_partnership',
  CAPACITY_SHARING = 'capacity_sharing',
  TECHNOLOGY_TRANSFER = 'technology_transfer',
  JOINT_MARKETING = 'joint_marketing',
  SUSTAINABILITY_INITIATIVE = 'sustainability_initiative',
  RISK_SHARING = 'risk_sharing',
}

export enum CollaborationStatus {
  PROPOSED = 'proposed',
  NEGOTIATING = 'negotiating',
  ACTIVE = 'active',
  ON_HOLD = 'on_hold',
  COMPLETED = 'completed',
  TERMINATED = 'terminated',
}

export enum CollaborationMaturity {
  EXPLORATORY = 'exploratory',
  PILOT = 'pilot',
  SCALING = 'scaling',
  MATURE = 'mature',
  TRANSFORMATIONAL = 'transformational',
}

@Entity('supplier_collaborations')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['collaborationType', 'status'])
export class SupplierCollaboration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Supplier)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({
    type: 'enum',
    enum: CollaborationType,
  })
  collaborationType: CollaborationType;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CollaborationStatus,
    default: CollaborationStatus.PROPOSED,
  })
  status: CollaborationStatus;

  @Column({
    type: 'enum',
    enum: CollaborationMaturity,
    default: CollaborationMaturity.EXPLORATORY,
  })
  maturity: CollaborationMaturity;

  @Column({ type: 'jsonb', default: {} })
  objectives: Array<{
    objective: string;
    kpi: string;
    target: number;
    currentValue: number;
    unit: string;
    priority: number;
  }>;

  @Column({ type: 'jsonb', default: {} })
  scope: {
    categories?: string[];
    regions?: string[];
    businessUnits?: string[];
    products?: string[];
    services?: string[];
  };

  @Column({ type: 'jsonb', default: {} })
  governance: {
    steeringCommittee: Array<{ role: string; organization: 'buyer' | 'supplier'; name: string; email: string }>;
    workingGroups: Array<{ name: string; purpose: string; members: string[]; cadence: string }>;
    escalationPath: Array<{ level: number; role: string; organization: 'buyer' | 'supplier'; sla: string }>;
    decisionRights: Record<string, 'buyer' | 'supplier' | 'joint'>;
  };

  @Column({ type: 'jsonb', default: {} })
  commercialModel: {
    revenueSharing?: { enabled: boolean; model: string; buyerShare: number; supplierShare: number };
    costSharing?: { enabled: boolean; model: string; split: Record<string, number> };
    investmentRequired?: { buyer: number; supplier: number; currency: string };
    roiTargets?: { buyer: number; supplier: number; timeframe: string };
    paymentTerms?: string;
    invoicingFrequency?: string;
  };

  @Column({ type: 'jsonb', default: {} })
  intellectualProperty: {
    backgroundIp?: { buyer: string[]; supplier: string[] };
    foregroundIpOwnership?: 'buyer' | 'supplier' | 'joint' | 'case_by_case';
    licensingTerms?: string;
    publicationRights?: string;
    confidentialityLevel?: 'standard' | 'enhanced' | 'strict';
  };

  @Column({ type: 'jsonb', default: {} })
  riskManagement: {
    sharedRisks: Array<{ risk: string; mitigation: string; owner: 'buyer' | 'supplier' | 'joint' }>;
    insuranceRequirements: string[];
    businessContinuityPlan: boolean;
    disasterRecoveryPlan: boolean;
    dataProtectionAddendum: boolean;
  };

  @Column({ type: 'jsonb', default: {} })
  performanceMetrics: {
    kpis: Array<{ name: string; target: number; frequency: string; owner: string }>;
    reportingCadence: string;
    reviewCadence: string;
    scorecardEnabled: boolean;
  };

  @Column({ type: 'jsonb', default: {} })
  timeline: {
    startDate: Date;
    endDate?: Date;
    milestones: Array<{
      name: string;
      description: string;
      targetDate: Date;
      actualDate?: Date;
      status: 'pending' | 'in_progress' | 'completed' | 'delayed';
      owner: string;
      dependencies: string[];
    }>;
    phases?: Array<{
      name: string;
      startDate: Date;
      endDate: Date;
      deliverables: string[];
      gateCriteria: string[];
    }>;
  };

  @Column({ type: 'jsonb', default: {} })
  resources: {
    buyerTeam: Array<{ role: string; fte: number; skills: string[] }>;
    supplierTeam: Array<{ role: string; fte: number; skills: string[] }>;
    sharedFacilities: string[];
    technologyPlatform: string[];
    budget: { buyer: number; supplier: number; currency: string };
  };

  @Column({ type: 'jsonb', default: {} })
  outcomes: {
    achievedObjectives: Array<{ objective: string; achieved: boolean; value: number; evidence: string }>;
    quantifiedBenefits: Array<{ benefit: string; value: number; unit: string; currency: string }>;
    lessonsLearned: string[];
    intellectualPropertyCreated: string[];
    patentsFiled: number;
    publications: number;
    newProductsLaunched: number;
    revenueGenerated: number;
    costSavings: number;
  };

  @Column({ type: 'uuid', nullable: true })
  createdById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid', nullable: true })
  sponsorId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'sponsor_id' })
  sponsor: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;
}

@Entity('supplier_collaboration_activities')
@Index(['collaborationId', 'activityDate'])
@Index(['activityType', 'status'])
export class SupplierCollaborationActivity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  collaborationId: string;

  @ManyToOne(() => SupplierCollaboration)
  @JoinColumn({ name: 'collaboration_id' })
  collaboration: SupplierCollaboration;

  @Column({ length: 100 })
  activityType: string;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 50, default: 'planned' })
  status: 'planned' | 'in_progress' | 'completed' | 'cancelled' | 'blocked';

  @Column({ type: Date })
  activityDate: Date;

  @Column({ type: Date, nullable: true })
  completedDate: Date;

  @Column({ type: 'uuid', nullable: true })
  ownerId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'jsonb', default: {} })
  deliverables: Array<{
    name: string;
    description: string;
    status: 'pending' | 'in_review' | 'approved' | 'rejected';
    dueDate: Date;
    submittedDate?: Date;
    reviewerId?: string;
  }>;

  @Column({ type: 'jsonb', default: {} })
  participants: Array<{
    userId: string;
    organization: 'buyer' | 'supplier';
    role: string;
    attendance: 'required' | 'optional' | 'informed';
  }>;

  @Column({ type: 'jsonb', default: {} })
  outcomes: {
    decisions: string[];
    actionItems: Array<{ action: string; owner: string; dueDate: Date; status: string }>;
    risksIdentified: string[];
    issuesRaised: string[];
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}

@Entity('supplier_collaboration_ideas')
@Index(['organizationId', 'status'])
@Index(['supplierId', 'status'])
@Index(['category', 'status'])
export class SupplierCollaborationIdea {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Supplier)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ length: 255 })
  title: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ length: 100 })
  category: string;

  @Column({ length: 50, default: 'submitted' })
  status: 'submitted' | 'under_review' | 'approved' | 'rejected' | 'implemented' | 'archived';

  @Column({ type: 'jsonb', default: {} })
  evaluation: {
    strategicFit: number;
    feasibility: number;
    financialImpact: number;
    riskLevel: number;
    innovationScore: number;
    overallScore: number;
    evaluatedBy: string[];
    evaluatedAt: Date;
    comments: string;
  };

  @Column({ type: 'jsonb', default: {} })
  businessCase: {
    problemStatement: string;
    proposedSolution: string;
    estimatedInvestment: number;
    estimatedReturn: number;
    paybackPeriod: string;
    npv: number;
    irr: number;
    assumptions: string[];
    risks: Array<{ risk: string; likelihood: string; impact: string; mitigation: string }>;
  };

  @Column({ type: 'jsonb', default: {} })
  implementation: {
    phases: Array<{ name: string; duration: string; milestones: string[]; resources: string[] }>;
    team: Array<{ role: string; organization: 'buyer' | 'supplier'; fte: number }>;
    budget: number;
    timeline: string;
    dependencies: string[];
  };

  @Column({ type: 'uuid', nullable: true })
  submittedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'submitted_by_id' })
  submittedBy: User;

  @Column({ type: 'uuid', nullable: true })
  collaborationId: string;

  @ManyToOne(() => SupplierCollaboration)
  @JoinColumn({ name: 'collaboration_id' })
  collaboration: SupplierCollaboration;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  implementedAt: Date;
}

@Entity('supplier_collaboration_portal_access')
@Index(['organizationId', 'supplierId', 'userId'])
export class SupplierCollaborationPortalAccess {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  supplierId: string;

  @ManyToOne(() => Supplier)
  @JoinColumn({ name: 'supplier_id' })
  supplier: Supplier;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ length: 50 })
  role: 'admin' | 'manager' | 'contributor' | 'viewer';

  @Column({ type: 'jsonb', default: {} })
  permissions: {
    collaborations: { read: boolean; write: boolean; delete: boolean };
    activities: { read: boolean; write: boolean; delete: boolean };
    ideas: { read: boolean; write: boolean; delete: boolean; evaluate: boolean };
    documents: { read: boolean; write: boolean; delete: boolean };
    reports: { read: boolean; export: boolean };
    settings: { read: boolean; write: boolean };
  };

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastAccessedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  grantedById: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'granted_by_id' })
  grantedBy: User;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
