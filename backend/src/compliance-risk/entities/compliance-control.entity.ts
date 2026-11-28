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
import { ComplianceRequirement } from './compliance-requirement.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ComplianceTest } from './compliance-test.entity';
import { ComplianceIncident } from './compliance-incident.entity';

export enum ControlType {
  PREVENTIVE = 'preventive',
  DETECTIVE = 'detective',
  CORRECTIVE = 'corrective',
  DIRECTIVE = 'directive',
  COMPENSATING = 'compensating',
}

export enum ControlFrequency {
  CONTINUOUS = 'continuous',
  REAL_TIME = 'real_time',
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  SEMI_ANNUAL = 'semi_annual',
  ANNUAL = 'annual',
  AD_HOC = 'ad_hoc',
}

export enum ControlStatus {
  DESIGNED = 'designed',
  IMPLEMENTED = 'implemented',
  OPERATING = 'operating',
  TESTING = 'testing',
  DEFICIENT = 'deficient',
  RETIRED = 'retired',
}

export enum ControlAutomation {
  MANUAL = 'manual',
  SEMI_AUTOMATED = 'semi_automated',
  FULLY_AUTOMATED = 'fully_automated',
  AI_DRIVEN = 'ai_driven',
}

@Entity('compliance_controls')
@Index(['requirementId', 'status'])
@Index(['organizationId', 'status'])
@Index(['ownerId', 'status'])
@Index(['controlId'], { unique: true })
export class ComplianceControl {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  controlId: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ControlType })
  type: ControlType;

  @Column({ type: 'enum', enum: ControlFrequency })
  frequency: ControlFrequency;

  @Column({ type: 'enum', enum: ControlStatus, default: ControlStatus.DESIGNED })
  status: ControlStatus;

  @Column({ type: 'enum', enum: ControlAutomation, default: ControlAutomation.MANUAL })
  automation: ControlAutomation;

  @Column({ type: 'jsonb', nullable: true })
  design: {
    objective: string;
    procedure: string;
    responsibleRole: string;
    segregationOfDuties?: boolean;
    documentation?: string;
    evidenceRetention?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  implementation: {
    systems?: string[];
    tools?: string[];
    processes?: string[];
    dataSources?: string[];
    configuration?: Record<string, any>;
    deployedAt?: Date;
    version?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  testing: {
    approach: 'inquiry' | 'observation' | 'inspection' | 'reperformance' | 'analytical' | 'automated';
    sampleSize?: number;
    samplingMethod?: string;
    testProcedure?: string;
    expectedResults?: string;
    frequency?: ControlFrequency;
    lastTestedAt?: Date;
    nextTestDueAt?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  metrics: {
    keyPerformanceIndicators?: Array<{
      name: string;
      target: number;
      unit: string;
      frequency: ControlFrequency;
    }>;
    keyRiskIndicators?: Array<{
      name: string;
      threshold: number;
      unit: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  deficiencies: Array<{
    id: string;
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    identifiedAt: Date;
    status: 'open' | 'in_progress' | 'resolved' | 'accepted_risk';
    remediationPlan?: string;
    targetResolutionDate?: Date;
    actualResolutionDate?: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    frameworkReferences?: string[];
    relatedControls?: string[];
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => ComplianceRequirement, (requirement) => requirement.controls, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'requirement_id' })
  requirement: ComplianceRequirement;

  @Column({ type: 'uuid' })
  requirementId: string;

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

  @OneToMany(() => ComplianceTest, (test) => test.control)
  tests: ComplianceTest[];

  @OneToMany(() => ComplianceIncident, (incident) => incident.control)
  incidents: ComplianceIncident[];
}