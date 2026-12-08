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
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ApiTestSuiteType {
  FUNCTIONAL = 'functional',
  CONTRACT = 'contract',
  SECURITY = 'security',
  PERFORMANCE = 'performance',
  REGRESSION = 'regression',
  INTEGRATION = 'integration',
}

export enum ApiTestSuiteStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum ApiTestResultStatus {
  PASSED = 'passed',
  FAILED = 'failed',
  SKIPPED = 'skipped',
  ERROR = 'error',
}

@Entity('api_test_suites')
@Index(['organization_id', 'status'])
@Index(['suite_type'])
@Index(['created_at'])
export class ApiTestSuite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ApiTestSuiteType })
  suite_type: ApiTestSuiteType;

  @Column({ type: 'enum', enum: ApiTestSuiteStatus, default: ApiTestSuiteStatus.DRAFT })
  status: ApiTestSuiteStatus;

  @Column({ type: 'text', nullable: true })
  base_url: string;

  @Column({ type: 'jsonb', default: {} })
  auth_config: any;

  @Column({ type: 'jsonb', default: [] })
  headers: any[];

  @Column({ type: 'jsonb', default: [] })
  test_cases: any[];

  @Column({ type: 'jsonb', default: {} })
  environment_variables: any;

  @Column({ type: 'integer', default: 0 })
  total_tests: number;

  @Column({ type: 'integer', default: 0 })
  passed_tests: number;

  @Column({ type: 'integer', default: 0 })
  failed_tests: number;

  @Column({ type: 'integer', default: 0 })
  skipped_tests: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_run_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  last_run_results: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    errored: number;
  } | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;
}

@Entity('api_test_runs')
@Index(['organization_id', 'suite_id'])
@Index(['status'])
@Index(['started_at'])
export class ApiTestRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  suite_id: string;

  @Column({ type: 'uuid', nullable: true })
  triggered_by_id: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'jsonb', default: [] })
  results: any[];

  @Column({ type: 'integer', default: 0 })
  total: number;

  @Column({ type: 'integer', default: 0 })
  passed: number;

  @Column({ type: 'integer', default: 0 })
  failed: number;

  @Column({ type: 'integer', default: 0 })
  skipped: number;

  @Column({ type: 'integer', default: 0 })
  errored: number;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp with time zone', nullable: true })
  completed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
