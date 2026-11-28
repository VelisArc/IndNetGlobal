import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

export enum ApplicationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  ARCHIVED = 'archived',
}

export enum ApplicationType {
  WEB = 'web',
  MOBILE = 'mobile',
  DESKTOP = 'desktop',
  SERVER = 'server',
  CLI = 'cli',
  OTHER = 'other',
}

export enum OAuthGrantType {
  AUTHORIZATION_CODE = 'authorization_code',
  CLIENT_CREDENTIALS = 'client_credentials',
  REFRESH_TOKEN = 'refresh_token',
  DEVICE_CODE = 'device_code',
}

@Entity('developer_applications')
@Index(['organizationId', 'clientId'], { unique: true })
@Index(['organizationId', 'status'])
@Index(['organizationId', 'userId'])
export class DeveloperApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ length: 100 })
  clientId: string;

  @Column({ length: 255, nullable: true })
  clientSecretHash: string;

  @Column({
    type: 'enum',
    enum: ApplicationType,
    default: ApplicationType.WEB,
  })
  type: ApplicationType;

  @Column({
    type: 'enum',
    enum: ApplicationStatus,
    default: ApplicationStatus.PENDING,
  })
  status: ApplicationStatus;

  @Column({ type: 'jsonb', default: [] })
  redirectUris: string[];

  @Column({ type: 'jsonb', default: [] })
  allowedOrigins: string[];

  @Column({ type: 'jsonb', default: [] })
  grantTypes: OAuthGrantType[];

  @Column({ type: 'jsonb', default: [] })
  scopes: string[];

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  logoUrl: string;

  @Column({ type: 'text', nullable: true })
  websiteUrl: string;

  @Column({ type: 'text', nullable: true })
  privacyPolicyUrl: string;

  @Column({ type: 'text', nullable: true })
  termsOfServiceUrl: string;

  @Column({ nullable: true })
  approvedAt: Date;

  @Column({ nullable: true })
  approvedById: string;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ type: 'bigint', default: 0 })
  requestCount: number;

  @Column({ type: 'bigint', default: 0 })
  errorCount: number;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organization_id' })
  organization: Organization;

  @Column()
  organizationId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'created_by' })
  createdBy: User;

  @Column()
  createdById: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'updated_by' })
  updatedBy: User;

  @Column({ nullable: true })
  updatedById: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}