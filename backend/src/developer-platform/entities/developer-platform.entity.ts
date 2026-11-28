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

export enum ProjectStatus {
  ACTIVE = 'active',
  ARCHIVED = 'archived',
  DEPRECATED = 'deprecated',
  TEMPLATE = 'template',
}

export enum EnvironmentType {
  DEVELOPMENT = 'development',
  STAGING = 'staging',
  PRODUCTION = 'production',
  TESTING = 'testing',
  PREVIEW = 'preview',
  FEATURE = 'feature',
}

export enum DeploymentStatus {
  PENDING = 'pending',
  BUILDING = 'building',
  DEPLOYING = 'deploying',
  SUCCESS = 'success',
  FAILED = 'failed',
  ROLLED_BACK = 'rolled_back',
  CANCELLED = 'cancelled',
}

export enum PipelineStatus {
  ACTIVE = 'active',
  PAUSED = 'paused',
  DISABLED = 'disabled',
  ARCHIVED = 'archived',
}

export enum BuildStatus {
  QUEUED = 'queued',
  RUNNING = 'running',
  SUCCESS = 'success',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  TIMEOUT = 'timeout',
}

export enum ArtifactType {
  DOCKER_IMAGE = 'docker_image',
  JAR = 'jar',
  WAR = 'war',
  NPM_PACKAGE = 'npm_package',
  PYTHON_WHEEL = 'python_wheel',
  BINARY = 'binary',
  SOURCE = 'source',
  HELM_CHART = 'helm_chart',
  TERRAFORM_MODULE = 'terraform_module',
  KUBERNETES_MANIFEST = 'kubernetes_manifest',
  CUSTOM = 'custom',
}

export enum FeatureFlagStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  ARCHIVED = 'archived',
}

export enum FeatureFlagType {
  BOOLEAN = 'boolean',
  STRING = 'string',
  NUMBER = 'number',
  JSON = 'json',
}

@Entity('dp_projects')
@Index(['organization_id', 'status'])
@Index(['project_code', 'organization_id'], { unique: true })
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  project_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ProjectStatus, default: ProjectStatus.ACTIVE })
  status: ProjectStatus;

  @Column({ type: 'jsonb', nullable: true })
  settings: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  owner_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'owner_id' })
  owner: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Environment, (e) => e.project)
  environments: Environment[];

  @OneToMany(() => Pipeline, (p) => p.project)
  pipelines: Pipeline[];

  @OneToMany(() => FeatureFlag, (f) => f.project)
  feature_flags: FeatureFlag[];
}

@Entity('dp_environments')
@Index(['organization_id', 'project_id', 'environment_type'])
@Index(['environment_code', 'organization_id'], { unique: true })
export class Environment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => Project, (p) => p.environments)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  environment_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'enum', enum: EnvironmentType })
  environment_type: EnvironmentType;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  secrets: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  resources: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Deployment, (d) => d.environment)
  deployments: Deployment[];
}

@Entity('dp_pipelines')
@Index(['organization_id', 'project_id', 'status'])
@Index(['pipeline_code', 'organization_id'], { unique: true })
export class Pipeline {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => Project, (p) => p.pipelines)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  pipeline_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: PipelineStatus, default: PipelineStatus.ACTIVE })
  status: PipelineStatus;

  @Column({ type: 'jsonb', nullable: true })
  definition: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  triggers: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variables: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;

  @OneToMany(() => Build, (b) => b.pipeline)
  builds: Build[];
}

@Entity('dp_builds')
@Index(['organization_id', 'pipeline_id', 'status'])
@Index(['build_number', 'organization_id'], { unique: true })
export class Build {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  pipeline_id: string;

  @ManyToOne(() => Pipeline, (p) => p.builds)
  @JoinColumn({ name: 'pipeline_id' })
  pipeline: Pipeline;

  @Column({ type: 'int' })
  @Index()
  build_number: number;

  @Column({ type: 'enum', enum: BuildStatus, default: BuildStatus.QUEUED })
  status: BuildStatus;

  @Column({ type: 'jsonb', nullable: true })
  source: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  artifacts: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  logs: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  test_results: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  code_coverage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  security_scan: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  triggered_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'triggered_by_id' })
  triggered_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('dp_deployments')
@Index(['organization_id', 'environment_id', 'status'])
@Index(['deployment_number', 'organization_id'], { unique: true })
export class Deployment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  environment_id: string;

  @ManyToOne(() => Environment, (e) => e.deployments)
  @JoinColumn({ name: 'environment_id' })
  environment: Environment;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  build_id: string;

  @ManyToOne(() => Build, { nullable: true })
  @JoinColumn({ name: 'build_id' })
  build: Build;

  @Column({ type: 'int' })
  @Index()
  deployment_number: number;

  @Column({ type: 'enum', enum: DeploymentStatus, default: DeploymentStatus.PENDING })
  status: DeploymentStatus;

  @Column({ type: 'jsonb', nullable: true })
  strategy: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  artifacts: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rollback_info: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true })
  started_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  deployed_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'deployed_by_id' })
  deployed_by: User;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('dp_artifacts')
@Index(['organization_id', 'project_id', 'artifact_type'])
@Index(['artifact_id', 'organization_id'], { unique: true })
export class Artifact {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  artifact_id: string;

  @Column({ type: 'enum', enum: ArtifactType })
  artifact_type: ArtifactType;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  version: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'varchar', length: 500, nullable: true })
  storage_url: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  digest: string;

  @Column({ type: 'bigint', default: 0 })
  size_bytes: number;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  uploaded_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'uploaded_by_id' })
  uploaded_by: User;

  @Column({ type: 'timestamp', nullable: true })
  uploaded_at: Date;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

@Entity('dp_feature_flags')
@Index(['organization_id', 'project_id', 'status'])
@Index(['flag_key', 'organization_id'], { unique: true })
export class FeatureFlag {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => Project, (p) => p.feature_flags)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'varchar', length: 100 })
  @Index()
  flag_key: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: FeatureFlagType })
  flag_type: FeatureFlagType;

  @Column({ type: 'enum', enum: FeatureFlagStatus, default: FeatureFlagStatus.ACTIVE })
  status: FeatureFlagStatus;

  @Column({ type: 'jsonb', nullable: true })
  default_value: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  targeting_rules: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  rollout_percentage: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  variants: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum SecretType {
  STRING = 'string',
  NUMBER = 'number',
  BOOLEAN = 'boolean',
  JSON = 'json',
  FILE = 'file',
  CERTIFICATE = 'certificate',
  SSH_KEY = 'ssh_key',
  API_KEY = 'api_key',
  DATABASE_URL = 'database_url',
  CUSTOM = 'custom',
}

@Entity('dp_secrets')
@Index(['organization_id', 'project_id', 'environment_id'])
@Index(['secret_key', 'organization_id'], { unique: true })
export class Secret {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  project_id: string;

  @ManyToOne(() => Project, { nullable: true })
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  environment_id: string;

  @ManyToOne(() => Environment, { nullable: true })
  @JoinColumn({ name: 'environment_id' })
  environment: Environment;

  @Column({ type: 'varchar', length: 255 })
  @Index()
  secret_key: string;

  @Column({ type: 'enum', enum: SecretType })
  secret_type: SecretType;

  @Column({ type: 'text' })
  value: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: false })
  is_encrypted: boolean;

  @Column({ type: 'date', nullable: true })
  expires_at: Date;

  @Column({ type: 'jsonb', nullable: true })
  rotation_policy: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid', nullable: true })
  @Index()
  created_by_id: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'created_by_id' })
  created_by: User;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}

export enum ServiceType {
  MICROSERVICE = 'microservice',
  MONOLITH = 'monolith',
  SERVERLESS = 'serverless',
  CONTAINER = 'container',
  DATABASE = 'database',
  MESSAGE_QUEUE = 'message_queue',
  CACHE = 'cache',
  API_GATEWAY = 'api_gateway',
  SERVICE_MESH = 'service_mesh',
  LOAD_BALANCER = 'load_balancer',
  CDN = 'cdn',
  DNS = 'dns',
  MONITORING = 'monitoring',
  LOGGING = 'logging',
  TRACING = 'tracing',
  SECRETS_MANAGER = 'secrets_manager',
  CONFIG_MANAGER = 'config_manager',
  CUSTOM = 'custom',
}

@Entity('dp_services')
@Index(['organization_id', 'project_id', 'service_type'])
@Index(['service_code', 'organization_id'], { unique: true })
export class Service {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  @Index()
  project_id: string;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @Column({ type: 'varchar', length: 50 })
  @Index()
  service_code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: ServiceType })
  service_type: ServiceType;

  @Column({ type: 'jsonb', nullable: true })
  configuration: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  health_checks: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  scaling_config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  @Index()
  organization_id: string;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
