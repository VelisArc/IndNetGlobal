import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';

export enum FeatureFlagType {
  BOOLEAN = 'boolean',
  STRING = 'string',
  NUMBER = 'number',
  JSON = 'json',
}

export enum FeatureFlagStatus {
  DRAFT = 'draft',
  ACTIVE = 'active',
  ARCHIVED = 'archived',
}

export enum RuleOperator {
  EQUALS = 'equals',
  NOT_EQUALS = 'not_equals',
  CONTAINS = 'contains',
  NOT_CONTAINS = 'not_contains',
  STARTS_WITH = 'starts_with',
  ENDS_WITH = 'ends_with',
  GREATER_THAN = 'greater_than',
  LESS_THAN = 'less_than',
  GREATER_THAN_OR_EQUAL = 'greater_than_or_equal',
  LESS_THAN_OR_EQUAL = 'less_than_or_equal',
  IN = 'in',
  NOT_IN = 'not_in',
  EXISTS = 'exists',
  NOT_EXISTS = 'not_exists',
  REGEX = 'regex',
  SEMVER = 'semver',
}

export enum RuleMatchType {
  ALL = 'all',
  ANY = 'any',
  NONE = 'none',
}

export enum EnvironmentType {
  DEVELOPMENT = 'development',
  STAGING = 'staging',
  PRODUCTION = 'production',
  CUSTOM = 'custom',
}

@Entity('feature_flags')
@Index(['organizationId', 'key'], { unique: true })
export class FeatureFlagEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  projectId: string;

  @Column({ length: 255 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: FeatureFlagType,
    default: FeatureFlagType.BOOLEAN,
  })
  type: FeatureFlagType;

  @Column({
    type: 'simple-enum',
    enum: FeatureFlagStatus,
    default: FeatureFlagStatus.DRAFT,
  })
  status: FeatureFlagStatus;

  @Column({ type: 'simple-json', default: '{}' })
  defaultValue: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  targeting: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[];

  @Column({ default: 0 })
  evaluationCount: number;

  @Column({ default: 0 })
  uniqueUserCount: number;

  @Column({ type: Date, nullable: true })
  lastEvaluatedAt: Date;

  @Column({ type: Date, nullable: true })
  activatedAt: Date;

  @Column({ type: Date, nullable: true })
  archivedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @OneToMany(() => FeatureFlagVariantEntity, (variant) => variant.flag)
  variants: FeatureFlagVariantEntity[];

  @OneToMany(() => FeatureFlagRuleEntity, (rule) => rule.flag)
  rules: FeatureFlagRuleEntity[];

  @OneToMany(() => FeatureFlagEvaluationEntity, (evaluation) => evaluation.flag)
  evaluations: FeatureFlagEvaluationEntity[];

  @OneToMany(() => FeatureFlagSegmentEntity, (segment) => segment.flag)
  segments: FeatureFlagSegmentEntity[];

  @OneToMany(() => FeatureFlagAuditEntity, (audit) => audit.flag)
  auditLogs: FeatureFlagAuditEntity[];
}

@Entity('feature_flag_variants')
@Index(['flagId', 'key'], { unique: true })
export class FeatureFlagVariantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  flagId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  value: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  weight: number;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  evaluationCount: number;

  @Column({ default: 0 })
  uniqueUserCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => FeatureFlagEntity, (flag) => flag.variants)
  @JoinColumn({ name: 'flagId' })
  flag: FeatureFlagEntity;

  @OneToMany(() => FeatureFlagRuleEntity, (rule) => rule.variant)
  rules: FeatureFlagRuleEntity[];
}

@Entity('feature_flag_rules')
@Index(['flagId', 'priority'])
export class FeatureFlagRuleEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  flagId: string;

  @Column({ type: 'uuid', nullable: true })
  variantId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  conditions: Record<string, any>;

  @Column({
    type: 'simple-enum',
    enum: RuleMatchType,
    default: RuleMatchType.ALL,
  })
  matchType: RuleMatchType;

  @Column({ default: 0 })
  priority: number;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => FeatureFlagEntity, (flag) => flag.rules)
  @JoinColumn({ name: 'flagId' })
  flag: FeatureFlagEntity;

  @ManyToOne(() => FeatureFlagVariantEntity, (variant) => variant.rules)
  @JoinColumn({ name: 'variantId' })
  variant: FeatureFlagVariantEntity;
}

@Entity('feature_flag_evaluations')
@Index(['flagId', 'userId', 'environmentId'])
@Index(['flagId', 'timestamp'])
export class FeatureFlagEvaluationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  flagId: string;

  @Column({ type: 'uuid', nullable: true })
  variantId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  environmentId: string;

  @Column({ length: 255 })
  userId: string;

  @Column({ length: 255, nullable: true })
  sessionId: string;

  @Column({ type: 'simple-json', default: '{}' })
  context: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  matchedRules: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  result: Record<string, any>;

  @Column({ type: Date })
  timestamp: Date;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => FeatureFlagEntity, (flag) => flag.evaluations)
  @JoinColumn({ name: 'flagId' })
  flag: FeatureFlagEntity;

  @ManyToOne(() => FeatureFlagVariantEntity)
  @JoinColumn({ name: 'variantId' })
  variant: FeatureFlagVariantEntity;
}

@Entity('feature_flag_segments')
@Index(['flagId', 'key'], { unique: true })
export class FeatureFlagSegmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  flagId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'simple-json', default: '{}' })
  conditions: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: 0 })
  userCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;

  @ManyToOne(() => FeatureFlagEntity, (flag) => flag.segments)
  @JoinColumn({ name: 'flagId' })
  flag: FeatureFlagEntity;
}

@Entity('feature_flag_audits')
@Index(['flagId', 'timestamp'])
@Index(['organizationId', 'timestamp'])
export class FeatureFlagAuditEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  flagId: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  userId: string;

  @Column({ length: 100 })
  action: string;

  @Column({ type: 'simple-json', default: '{}' })
  oldValue: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  newValue: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ type: Date })
  timestamp: Date;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => FeatureFlagEntity, (flag) => flag.auditLogs)
  @JoinColumn({ name: 'flagId' })
  flag: FeatureFlagEntity;
}

@Entity('feature_flag_environments')
@Index(['organizationId', 'key'], { unique: true })
export class FeatureFlagEnvironmentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  organizationId: string;

  @Column({ length: 100 })
  key: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: EnvironmentType,
    default: EnvironmentType.CUSTOM,
  })
  type: EnvironmentType;

  @Column({ type: 'simple-json', default: '{}' })
  configuration: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  metadata: Record<string, any>;

  @Column({ default: true })
  isActive: boolean;

  @Column({ default: 0 })
  flagCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: Date, nullable: true })
  deletedAt: Date;
}

export { FeatureFlagVariantEntity } from './feature-flagging.entity';
export { FeatureFlagRuleEntity } from './feature-flagging.entity';
export { FeatureFlagEvaluationEntity } from './feature-flagging.entity';
export { FeatureFlagSegmentEntity } from './feature-flagging.entity';
export { FeatureFlagAuditEntity } from './feature-flagging.entity';
export { FeatureFlagEnvironmentEntity } from './feature-flagging.entity';