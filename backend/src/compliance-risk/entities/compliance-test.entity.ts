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
import { ComplianceControl } from './compliance-control.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum TestType {
  DESIGN_EFFECTIVENESS = 'design_effectiveness',
  OPERATING_EFFECTIVENESS = 'operating_effectiveness',
  WALKTHROUGH = 'walkthrough',
  INQUIRY = 'inquiry',
  OBSERVATION = 'observation',
  INSPECTION = 'inspection',
  REPERFORMANCE = 'reperformance',
  ANALYTICAL_PROCEDURE = 'analytical_procedure',
  AUTOMATED = 'automated',
}

export enum TestResult {
  PASS = 'pass',
  FAIL = 'fail',
  PASS_WITH_EXCEPTIONS = 'pass_with_exceptions',
  NOT_APPLICABLE = 'not_applicable',
  INCONCLUSIVE = 'inconclusive',
}

export enum TestStatus {
  PLANNED = 'planned',
  IN_PROGRESS = 'in_progress',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

@Entity('compliance_tests')
@Index(['controlId', 'status'])
@Index(['organizationId', 'status'])
@Index(['testerId', 'status'])
@Index(['scheduledDate', 'status'])
@Index(['testNumber'], { unique: true })
export class ComplianceTest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  testNumber: string;

  @Column({ type: 'enum', enum: TestType })
  type: TestType;

  @Column({ type: 'enum', enum: TestStatus, default: TestStatus.PLANNED })
  status: TestStatus;

  @Column({ type: 'enum', enum: TestResult, nullable: true })
  result: TestResult;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  testPlan: {
    objective: string;
    procedure: string;
    sampleSelection: {
      method: 'random' | 'systematic' | 'judgmental' | 'haphazard' | 'block' | 'stratified' | 'full_population';
      populationSize?: number;
      sampleSize?: number;
      confidenceLevel?: number;
      expectedErrorRate?: number;
      tolerableErrorRate?: number;
    };
    dataRequirements?: string[];
    tools?: string[];
    estimatedHours?: number;
  };

  @Column({ type: 'jsonb', nullable: true })
  execution: {
    startDate?: Date;
    endDate?: Date;
    actualHours?: number;
    testerNotes?: string;
    deviations?: Array<{
      description: string;
      impact: 'none' | 'low' | 'medium' | 'high';
      resolved: boolean;
    }>;
    evidenceCollected?: Array<{
      type: string;
      reference: string;
      description: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  findings: Array<{
    description: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    cause?: string;
    effect?: string;
    recommendation?: string;
    managementResponse?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  exceptions: Array<{
    id: string;
    description: string;
    rootCause?: string;
    impact: 'none' | 'low' | 'medium' | 'high';
    compensatingControls?: string[];
    status: 'open' | 'resolved' | 'accepted';
    resolvedAt?: Date;
  }>;

  @Column({ type: 'date', nullable: true })
  scheduledDate: Date;

  @Column({ type: 'date', nullable: true })
  completedDate: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: {
    tags?: string[];
    category?: string;
    automationUsed?: boolean;
    aiAssisted?: boolean;
    customFields?: Record<string, any>;
  };

  @ManyToOne(() => ComplianceControl, (control) => control.tests, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'control_id' })
  control: ComplianceControl;

  @Column({ type: 'uuid' })
  controlId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ type: 'uuid' })
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'tester_id' })
  tester: User;

  @Column({ type: 'uuid' })
  testerId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewed_by_id' })
  reviewedBy: User;

  @Column({ type: 'uuid', nullable: true })
  reviewedById: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}