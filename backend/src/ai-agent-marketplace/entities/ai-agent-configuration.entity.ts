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
import { AiAgentInstallation } from './ai-agent-installation.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ConfigurationScope {
  GLOBAL = 'global',
  ORGANIZATION = 'organization',
  INSTALLATION = 'installation',
  USER = 'user',
  ENVIRONMENT = 'environment',
}

export enum ConfigurationType {
  SETTINGS = 'settings',
  SECRETS = 'secrets',
  ENVIRONMENT_VARIABLES = 'environment_variables',
  FEATURE_FLAGS = 'feature_flags',
  PROMPTS = 'prompts',
  MODELS = 'models',
  TOOLS = 'tools',
  WORKFLOWS = 'workflows',
  PERMISSIONS = 'permissions',
  INTEGRATIONS = 'integrations',
  CUSTOM = 'custom',
}

@Entity('ai_agent_configurations')
@Index(['installationId', 'scope', 'type'])
@Index(['organizationId', 'scope', 'type'])
@Index(['key', 'scope', 'type'])
@Index(['createdBy', 'scope'])
export class AiAgentConfiguration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ length: 100 })
  key: string;

  @Column('text', { nullable: true })
  description: string;

  @Column({
    type: 'simple-enum',
    enum: ConfigurationScope,
    default: ConfigurationScope.INSTALLATION,
  })
  scope: ConfigurationScope;

  @Column({
    type: 'simple-enum',
    enum: ConfigurationType,
    default: ConfigurationType.SETTINGS,
  })
  type: ConfigurationType;

  @Column({ type: 'simple-json', default: '{}' })
  value: Record<string, any>;

  @Column({ type: 'simple-json', default: '{}' })
  schema: {
    type: 'object';
    properties: Record<string, {
      type: string;
      description?: string;
      default?: any;
      enum?: any[];
      minimum?: number;
      maximum?: number;
      pattern?: string;
      format?: string;
      items?: Record<string, any>;
      required?: string[];
    }>;
    required: string[];
    additionalProperties: boolean;
  };

  @Column({ type: 'simple-json', default: '{}' })
  uiSchema: {
    'ui:order'?: string[];
    'ui:widget'?: Record<string, string>;
    'ui:options'?: Record<string, any>;
    'ui:fieldOrder'?: string[];
    [key: string]: any;
  };

  @Column({ type: 'simple-json', default: '{}' })
  validation: {
    rules: Array<{
      field: string;
      rule: 'required' | 'min' | 'max' | 'pattern' | 'custom' | 'enum' | 'type';
      value: any;
      message: string;
    }>;
    crossFieldRules: Array<{
      fields: string[];
      rule: 'equals' | 'notEquals' | 'sumEquals' | 'custom';
      value: any;
      message: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  metadata: {
    version: number;
    deprecated: boolean;
    deprecatedSince?: Date;
    replacementKey?: string;
    category: string;
    tags: string[];
    sensitive: boolean;
    encrypted: boolean;
    readOnly: boolean;
    systemManaged: boolean;
    exportable: boolean;
    importable: boolean;
    inheritance: {
      allowed: boolean;
      parentKey?: string;
      overrideStrategy: 'merge' | 'replace' | 'deep_merge';
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  environment: {
    development: Record<string, any>;
    staging: Record<string, any>;
    production: Record<string, any>;
    test: Record<string, any>;
    custom: Record<string, Record<string, any>>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  secrets: {
    keys: string[];
    encryptionKeyId?: string;
    rotationPolicy: {
      enabled: boolean;
      interval: string;
      lastRotatedAt?: Date;
      nextRotationAt?: Date;
    };
    accessControl: {
      roles: string[];
      users: string[];
      serviceAccounts: string[];
    };
    audit: {
      enabled: boolean;
      logAccess: boolean;
      logModification: boolean;
    };
  };

  @Column({ type: 'simple-json', default: '{}' })
  featureFlags: Record<string, {
    enabled: boolean;
    rolloutPercentage: number;
    targetingRules: Array<{
      attribute: string;
      operator: 'equals' | 'notEquals' | 'contains' | 'notContains' | 'in' | 'notIn' | 'greaterThan' | 'lessThan';
      value: any;
    }>;
    variants: Array<{
      key: string;
      value: any;
      weight: number;
    }>;
    startDate?: Date;
    endDate?: Date;
  }>;

  @Column({ nullable: true })
  installationId: string;

  @ManyToOne(() => AiAgentInstallation, (installation) => installation.configurations, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'installation_id' })
  installation: AiAgentInstallation;

  @Column({ nullable: true })
  organizationId: string;

  @ManyToOne(() => Organization)
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column({ nullable: true })
  createdBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @Column({ nullable: true })
  updatedBy: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'updated_by' })
  updater: User;

  @Column({ nullable: true })
  parentConfigurationId: string;

  @ManyToOne(() => AiAgentConfiguration)
  @JoinColumn({ name: 'parent_configuration_id' })
  parentConfiguration: AiAgentConfiguration;

  @Column({ type: 'simple-json', default: '{}' })
  audit: {
    createdAt: Date;
    createdBy: string;
    updatedAt: Date;
    updatedBy: string;
    changes: Array<{
      field: string;
      oldValue: any;
      newValue: any;
      changedBy: string;
      changedAt: Date;
      reason?: string;
    }>;
  };

  @Column({ type: 'simple-json', default: '{}' })
  deployment: {
    environments: string[];
    strategy: 'immediate' | 'rolling' | 'blue_green' | 'canary';
    rollbackOnFailure: boolean;
    validationRequired: boolean;
    approvalRequired: boolean;
    approvers: string[];
    scheduledAt?: Date;
    deployedAt?: Date;
    deployedBy?: string;
    status: 'pending' | 'deploying' | 'deployed' | 'failed' | 'rolled_back';
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}