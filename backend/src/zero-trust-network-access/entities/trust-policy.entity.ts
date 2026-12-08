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

export enum PolicyType {
  IDENTITY = 'identity',
  DEVICE = 'device',
  NETWORK = 'network',
  APPLICATION = 'application',
  DATA = 'data',
  SESSION = 'session',
}

export enum PolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
  ENFORCEMENT = 'enforcement',
  MONITORING = 'monitoring',
}

export enum Decision {
  ALLOW = 'allow',
  DENY = 'deny',
  CHALLENGE = 'challenge',
}

export enum TrustLevel {
  TRUSTED = 'trusted',
  NEUTRAL = 'neutral',
  UNTRUSTED = 'untrusted',
  UNKNOWN = 'unknown',
}

@Entity('trust_policies')
@Index(['organization_id', 'status'])
@Index(['policy_type'])
@Index(['created_at'])
export class TrustPolicy {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid', nullable: true })
  created_by_id: string;

  @Column({ type: 'varchar' })
  policy_name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PolicyType })
  policy_type: PolicyType;

  @Column({ type: 'enum', enum: PolicyStatus, default: PolicyStatus.DRAFT })
  status: PolicyStatus;

  @Column({ type: 'jsonb', default: {} })
  policy_conditions: any;

  @Column({ type: 'enum', enum: Decision, default: Decision.DENY })
  default_decision: Decision;

  @Column({ type: 'jsonb', default: [] })
  allowed_identities: any[];

  @Column({ type: 'jsonb', default: [] })
  denied_identities: any[];

  @Column({ type: 'jsonb', default: [] })
  allowed_devices: any[];

  @Column({ type: 'jsonb', default: [] })
  denied_devices: any[];

  @Column({ type: 'jsonb', default: [] })
  allowed_networks: any[];

  @Column({ type: 'jsonb', default: [] })
  denied_networks: any[];

  @Column({ type: 'jsonb', default: [] })
  allowed_applications: any[];

  @Column({ type: 'jsonb', default: [] })
  denied_applications: any[];

  @Column({ type: 'jsonb', default: [] })
  allowed_data_categories: any[];

  @Column({ type: 'jsonb', default: [] })
  denied_data_categories: any[];

  @Column({ type: 'jsonb', default: {} })
  session_config: any;

  @Column({ type: 'jsonb', default: {} })
  risk_config: any;

  @Column({ type: 'jsonb', default: [] })
  exceptions: any[];

  @Column({ type: 'integer', default: 0 })
  priority: number;

  @Column({ type: 'integer', default: 0 })
  evaluation_count: number;

  @Column({ type: 'integer', default: 0 })
  allow_count: number;

  @Column({ type: 'integer', default: 0 })
  deny_count: number;

  @Column({ type: 'integer', default: 0 })
  challenge_count: number;

  @Column({ type: 'timestamp with time zone', nullable: true })
  last_evaluated_at: Date;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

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

@Entity('trust_evaluations')
@Index(['organization_id', 'policy_id'])
@Index(['decision'])
@Index(['created_at'])
export class TrustEvaluation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'enum', enum: Decision, default: Decision.DENY })
  decision: Decision;

  @Column({ type: 'enum', enum: TrustLevel, default: TrustLevel.UNKNOWN })
  trust_level: TrustLevel;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  trust_score: number;

  @Column({ type: 'text', nullable: true })
  request_context: string;

  @Column({ type: 'jsonb', default: {} })
  evaluation_factors: any;

  @Column({ type: 'jsonb', default: {} })
  matched_conditions: any;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @Column({ type: 'integer', default: 0 })
  duration_ms: number;

  @CreateDateColumn()
  created_at: Date;
}
