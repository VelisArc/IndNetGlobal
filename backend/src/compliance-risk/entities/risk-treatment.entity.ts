import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Risk } from './risk.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TreatmentStrategy {
  AVOID = 'avoid',
  MITIGATE = 'mitigate',
  TRANSFER = 'transfer',
  ACCEPT = 'accept',
  EXPLOIT = 'exploit',
  SHARE = 'share',
}

export enum TreatmentStatus {
  PROPOSED = 'proposed',
  APPROVED = 'approved',
  IN_PROGRESS = 'in_progress',
  IMPLEMENTED = 'implemented',
  VERIFIED = 'verified',
  EFFECTIVE = 'effective',
  INEFFECTIVE = 'ineffective',
  CANCELLED = 'cancelled',
  ON_HOLD = 'on_hold',
}

export enum TreatmentType {
  CONTROL_IMPLEMENTATION = 'control_implementation',
  PROCESS_CHANGE = 'process_change',
  POLICY_UPDATE = 'policy_update',
  TECHNOLOGY_SOLUTION = 'technology_solution',
  TRAINING = 'training',
  INSURANCE = 'insurance',
  CONTRACTUAL = 'contractual',
  OUTSOURCING = 'outsourcing',
  BUSINESS_CONTINUITY = 'business_continuity',
  INCIDENT_RESPONSE = 'incident_response',
  MONITORING = 'monitoring',
  OTHER = 'other',
}

@Entity('risk_treatments')
@Index(['riskId', 'status'])
@Index(['organizationId', 'status'])
@Index(['ownerId', 'status'])
@Index(['targetDate', 'status'])
@Index(['treatmentNumber'], { unique: true })
export class RiskTreatment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  treatmentNumber: string;

  @Column({ type: 'enum', enum: TreatmentStrategy })
  strategy: TreatmentStrategy;

  @Column({ type: 'enum', enum: TreatmentType })
  type: TreatmentType;

  @Column({ type: 'enum', enum: TreatmentStatus, default: TreatmentStatus.PROPOSED })
  status: TreatmentStatus;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  design: {
    objective: string;
    approach: string;
    controlsToImplement?: string[];
    processesToChange?: string[];
    technologiesToDeploy?: string[];
    resourcesRequired?: Array<{
      type: 'human' | 'financial' | 'technological' | 'time';
      description: string;
      quantity?: number;
      cost?: number;
    }>;
    dependencies?: string[];
    assumptions?: string[];
    constraints?: string[];
  };

  @Column({ type: 'jsonb', nullable: true })
  implementation: {
    plan?: string;
    milestones?: Array<{
      id: string;
      name: string;
      description: string;
      dueDate: Date;
      status: 'not_started' | 'in_progress' | 'completed' | 'delayed';
      completedAt?: Date;
      ownerId?: string;
    }>;
    actualStartDate?: Date;
    actualEndDate?: Date;
    budget?: {
      approved: number;
      spent: number;
      currency: string;
    };
    resourcesAllocated?: Array<{
      type: string;
      description: string;
      quantity: number;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  effectiveness: {
    targetReduction: {
      likelihoodReduction: number; // percentage
      impactReduction: number; // percentage
      riskScoreReduction: number; // 1-25
    };
    actualReduction?: {
      likelihoodReduction: number;
      impactReduction: number;
      riskScoreReduction: number;
    };
    measurementMethod?: string;
    verificationDate?: Date;
    verifiedById?: string;
    kpis?: Array<{
      name: string;
      target: number;
      current: number;
      unit: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  residualRisk: {
    likelihood: 'rare' | 'unlikely' | 'possible' | 'likely' | 'almost_certain';
    impact: 'insignificant' | 'minor' | 'moderate' | 'major' | 'catastrophic';
    riskScore: number; // 1-25
    acceptable: boolean;
  };

  @Column({ type: 'jsonb', nullable: true })
  costBenefit: {
    implementationCost: number;
    annualOperatingCost: number;
    annualBenefit: number;
    paybackPeriodMonths?: number;
    npv?: number;
    roi?: number;
    currency: string;
  };

  @Column({ type: 'date', nullable: true })
  proposedDate: Date;

  @Column({ type: 'date', nullable: true })
  approvedDate: Date;

  @Column({ type: 'date', nullable: true })
  targetDate: Date;

  @Column({ type: 'date', nullable: true })
  implementedDate: Date;

  @Column({ type: 'date', nullable: true })
  verifiedDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    relatedTreatments?: string[];
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => Risk, (risk) => risk.treatments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'risk_id' })
  risk: Risk;

  @Column({ type: 'uuid' })
  riskId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid' })
  ownerId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'approved_by_id' })
  approvedBy: User;

  @Column({ type: 'uuid', nullable: true })
  approvedById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by_id' })
  createdBy: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by_id' })
  updatedBy: User;

  @Column({ type: 'uuid', nullable: true })
  updatedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}