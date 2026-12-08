import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { Connector } from './connector.entity';
import { ConnectorExecution } from './connector-execution.entity';

export enum CredentialStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  REVOKED = 'revoked',
  TESTING = 'testing',
  FAILED = 'failed',
  PENDING_ROTATION = 'pending_rotation',
}

export enum CredentialType {
  API_KEY = 'api_key',
  OAUTH2 = 'oauth2',
  BASIC_AUTH = 'basic_auth',
  BEARER_TOKEN = 'bearer_token',
  HMAC = 'hmac',
  JWT = 'jwt',
  CERTIFICATE = 'certificate',
  CUSTOM = 'custom',
}

@Entity('connector_credentials')
@Index(['connectorId', 'status'])
@Index(['name', 'connectorId'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['expiresAt', 'status'])
export class ConnectorCredential {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  connectorId: string;

  @ManyToOne(() => Connector, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connector_id' })
  connector: Connector;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: CredentialType,
  })
  type: CredentialType;

  @Column({ type: 'jsonb' })
  config: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  encryptedConfig: Record<string, string>;

  @Column({
    type: 'enum',
    enum: CredentialStatus,
    default: CredentialStatus.TESTING,
  })
  status: CredentialStatus;

  @Column({ type: 'uuid', nullable: true })
  organizationId: string;

  @Column({ type: 'uuid', nullable: true })
  workspaceId: string;

  @Column({ type: 'boolean', default: false })
  isDefault: boolean;

  @Column({ type: 'boolean', default: false })
  isShared: boolean;

  @Column({ type: 'jsonb', nullable: true })
  accessControl: {
    readRoles: string[];
    writeRoles: string[];
    executeRoles: string[];
    adminRoles: string[];
  };

  @Column({ type: 'timestamp', nullable: true })
  lastTestedAt: Date;

  @Column({ type: 'boolean', nullable: true })
  lastTestSuccess: boolean;

  @Column({ type: 'text', nullable: true })
  lastTestError: string;

  @Column({ type: 'jsonb', nullable: true })
  lastTestDetails: {
    latencyMs: number;
    endpoint: string;
    responseCode: number;
    permissions?: string[];
    scopes?: string[];
    rateLimits?: Record<string, number>;
  };

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  rotatedAt: Date;

  @Column({ type: 'uuid', nullable: true })
  rotatedBy: string;

  @Column({ type: 'jsonb', nullable: true })
  rotationPolicy: {
    enabled: boolean;
    intervalDays: number;
    notifyBeforeDays: number;
    autoRotate: boolean;
    rotationWindow?: { start: string; end: string; timezone: string };
  };

  @Column({ type: 'jsonb', nullable: true })
  usage: {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    lastUsedAt: Date;
    avgLatencyMs: number;
    totalDataTransferred: number;
  };

  @Column({ type: 'uuid' })
  createdBy: string;

  @Column({ type: 'uuid', nullable: true })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => ConnectorExecution, (exec) => exec.credential)
  executions: ConnectorExecution[];
}

@Entity('credential_rotation_history')
@Index(['credentialId', 'rotatedAt'])
export class CredentialRotationHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  credentialId: string;

  @ManyToOne(() => ConnectorCredential, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'credential_id' })
  credential: ConnectorCredential;

  @Column({ type: 'jsonb' })
  oldConfig: Record<string, any>;

  @Column({ type: 'jsonb' })
  newConfig: Record<string, any>;

  @Column({ type: 'varchar', length: 20 })
  trigger: 'manual' | 'scheduled' | 'expired' | 'compromised' | 'policy';

  @Column({ type: 'uuid' })
  rotatedBy: string;

  @Column({ type: 'boolean', default: true })
  success: boolean;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @Column({ type: 'jsonb', nullable: true })
  validationResults: {
    connectionTest: boolean;
    executionTest: boolean;
    permissionsValid: boolean;
  };

  @CreateDateColumn()
  rotatedAt: Date;
}