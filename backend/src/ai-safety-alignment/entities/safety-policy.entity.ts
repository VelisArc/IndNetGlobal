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

export enum SafetyPolicyType {
  CONTENT_FILTER = 'content_filter',
  TOPIC_RESTRICTION = 'topic_restriction',
  PII_REDACTION = 'pii_redaction',
  HALLUCINATION_GUARD = 'hallucination_guard',
  RATE_LIMIT = 'rate_limit',
  ACCESS_CONTROL = 'access_control',
}

export enum SafetyPolicyStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  DRAFT = 'draft',
}

export enum SafetyViolationAction {
  BLOCK = 'block',
  WARN = 'warn',
  REDACT = 'redact',
  LOG = 'log',
  ESCALATE = 'escalate',
}

@Entity('ai_safety_policies')
@Index(['organization_id', 'status'])
@Index(['policy_type'])
@Index(['created_at'])
export class SafetyPolicy {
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

  @Column({ type: 'enum', enum: SafetyPolicyType })
  policy_type: SafetyPolicyType;

  @Column({ type: 'enum', enum: SafetyPolicyStatus, default: SafetyPolicyStatus.DRAFT })
  status: SafetyPolicyStatus;

  @Column({ type: 'jsonb', default: {} })
  rules: any;

  @Column({ type: 'jsonb', default: [] })
  allowed_patterns: string[];

  @Column({ type: 'jsonb', default: [] })
  blocked_patterns: string[];

  @Column({ type: 'enum', enum: SafetyViolationAction, default: SafetyViolationAction.BLOCK })
  default_action: SafetyViolationAction;

  @Column({ type: 'jsonb', default: {} })
  action_config: any;

  @Column({ type: 'boolean', default: true })
  is_enabled: boolean;

  @Column({ type: 'integer', default: 0 })
  violation_count: number;

  @Column({ type: 'integer', default: 0 })
  blocked_count: number;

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

@Entity('ai_safety_violations')
@Index(['organization_id', 'policy_id'])
@Index(['action_taken'])
@Index(['created_at'])
export class SafetyViolation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organization_id: string;

  @Column({ type: 'uuid' })
  policy_id: string;

  @Column({ type: 'uuid', nullable: true })
  user_id: string;

  @Column({ type: 'text' })
  input_text: string;

  @Column({ type: 'text', nullable: true })
  matched_pattern: string;

  @Column({ type: 'enum', enum: SafetyPolicyType })
  policy_type: SafetyPolicyType;

  @Column({ type: 'enum', enum: SafetyViolationAction })
  action_taken: SafetyViolationAction;

  @Column({ type: 'text', nullable: true })
  output_text: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: any;

  @CreateDateColumn()
  created_at: Date;
}
