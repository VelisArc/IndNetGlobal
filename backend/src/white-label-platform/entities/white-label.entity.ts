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
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsObject, IsNumber, IsBoolean } from 'class-validator';

export enum TenantUserStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  INVITED = 'invited',
  SUSPENDED = 'suspended',
  DELETED = 'deleted',
}

export enum WebhookDeliveryStatus {
  PENDING = 'pending',
  DELIVERED = 'delivered',
  FAILED = 'failed',
  RETRYING = 'retrying',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  TRIALING = 'trialing',
  PAST_DUE = 'past_due',
  CANCELLED = 'cancelled',
  ENDED = 'ended',
  PAUSED = 'paused',
}

export enum BillingInterval {
  MONTHLY = 'monthly',
  YEARLY = 'yearly',
}

export enum TenantStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  SUSPENDED = 'suspended',
  PENDING_SETUP = 'pending_setup',
  TRIAL = 'trial',
  EXPIRED = 'expired',
}

export enum ThemeMode {
  LIGHT = 'light',
  DARK = 'dark',
  AUTO = 'auto',
}

export enum CustomDomainStatus {
  PENDING = 'pending',
  VERIFYING = 'verifying',
  ACTIVE = 'active',
  FAILED = 'failed',
  EXPIRED = 'expired',
}

export enum FeatureFlagScope {
  GLOBAL = 'global',
  TENANT = 'tenant',
  USER = 'user',
}

export enum EmailTemplateType {
  WELCOME = 'welcome',
  PASSWORD_RESET = 'password_reset',
  EMAIL_VERIFICATION = 'email_verification',
  INVITATION = 'invitation',
  NOTIFICATION = 'notification',
  SECURITY_ALERT = 'security_alert',
  BILLING = 'billing',
  CUSTOM = 'custom',
}

@Entity('whitelabel_tenants')
@Index('IDX_whitelabel_tenants_organization_id_status', ['organizationId', 'status'])
@Index('UQ_whitelabel_tenants_subdomain', ['subdomain'], { unique: true })
@Index('UQ_whitelabel_tenants_custom_domain', ['customDomain'], { unique: true })
export class TenantEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ unique: true })
  @IsString()
  subdomain: string;

  @ApiProperty()
  @Column({ nullable: true, unique: true })
  @IsOptional()
  @IsString()
  customDomain?: string;

  @ApiProperty({ enum: CustomDomainStatus })
  @Column({ type: 'simple-enum', enum: CustomDomainStatus, default: CustomDomainStatus.PENDING, nullable: true })
  @IsOptional()
  @IsEnum(CustomDomainStatus)
  customDomainStatus?: CustomDomainStatus;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  customDomainVerifiedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  customDomainSslStatus?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  customDomainSslExpiresAt?: Date;

  @ApiProperty({ enum: TenantStatus })
  @Column({ type: 'simple-enum', enum: TenantStatus, default: TenantStatus.PENDING_SETUP })
  @IsEnum(TenantStatus)
  status: TenantStatus;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  logo?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  favicon?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  theme?: Record<string, any>;

  @ApiProperty({ enum: ThemeMode, default: ThemeMode.LIGHT })
  @Column({ type: 'simple-enum', enum: ThemeMode, default: ThemeMode.LIGHT })
  @IsEnum(ThemeMode)
  themeMode: ThemeMode;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  colors?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  fonts?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  customCss?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  customJs?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  emailTemplatesConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  emailSettings?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  smtpConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  dnsRecords?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  featureFlagsConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  integrations?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  apiConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  webhookConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  ssoConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  oauthConfig?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  trialExpiresAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  subscriptionExpiresAt?: Date;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  userCount: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  activeUserCount: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  apiRequestCount: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  storageUsedBytes: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastActivityAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => TenantUserEntity, (user) => user.tenant)
  users: TenantUserEntity[];

  @OneToMany(() => TenantThemeEntity, (theme) => theme.tenant)
  themes: TenantThemeEntity[];

  @OneToMany(() => TenantEmailTemplateEntity, (template) => template.tenant)
  emailTemplates: TenantEmailTemplateEntity[];

  @OneToMany(() => TenantFeatureFlagEntity, (flag) => flag.tenant)
  featureFlagList: TenantFeatureFlagEntity[];

  @OneToMany(() => TenantAnalyticsEntity, (analytics) => analytics.tenant)
  analytics: TenantAnalyticsEntity[];
}

@Entity('whitelabel_tenant_users')
@Index('UQ_whitelabel_tenant_users_tenant_id_user_id', ['tenantId', 'userId'], { unique: true })
@Index('IDX_whitelabel_tenant_users_tenant_id_email', ['tenantId', 'email'])
@Index('IDX_whitelabel_tenant_users_tenant_id_status', ['tenantId', 'status'])
export class TenantUserEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'user_id' })
  userId: string;

  @ApiProperty()
  @Column()
  @IsString()
  email: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  displayName?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  avatar?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: TenantUserStatus, default: TenantUserStatus.ACTIVE })
  @IsEnum(TenantUserStatus)
  status: TenantUserStatus;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  roles?: string[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  permissions?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  preferences?: Record<string, any>;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  lastLoginAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  invitedAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  invitedById?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => TenantEntity, (tenant) => tenant.users)
  @JoinColumn({ name: 'tenant_id' })
  tenant: TenantEntity;
}


@Entity('whitelabel_themes')
@Index('IDX_whitelabel_themes_tenant_id_name', ['tenantId', 'name'])
@Index('IDX_whitelabel_themes_tenant_id_is_default', ['tenantId', 'isDefault'])
export class TenantThemeEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  config: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  colors?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  fonts?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  components?: Record<string, any>;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  isDefault: boolean;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  isSystem: boolean;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => TenantEntity, (tenant) => tenant.themes)
  @JoinColumn({ name: 'tenant_id' })
  tenant: TenantEntity;
}

@Entity('whitelabel_email_templates')
@Index('IDX_whitelabel_email_templates_tenant_id_type', ['tenantId', 'type'])
@Index('IDX_whitelabel_email_templates_tenant_id_name', ['tenantId', 'name'])
export class TenantEmailTemplateEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty({ enum: EmailTemplateType })
  @Column({ type: 'simple-enum', enum: EmailTemplateType })
  @IsEnum(EmailTemplateType)
  type: EmailTemplateType;

  @ApiProperty()
  @Column()
  @IsString()
  subject: string;

  @ApiProperty()
  @Column({ type: 'text' })
  @IsString()
  htmlContent: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  textContent?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  variables?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  isDefault: boolean;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => TenantEntity, (tenant) => tenant.emailTemplates)
  @JoinColumn({ name: 'tenant_id' })
  tenant: TenantEntity;
}

@Entity('whitelabel_feature_flags')
@Index('IDX_whitelabel_feature_flags_tenant_id_key', ['tenantId', 'key'])
@Index('IDX_whitelabel_feature_flags_tenant_id_enabled', ['tenantId', 'enabled'])
export class TenantFeatureFlagEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  key: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ enum: FeatureFlagScope, default: FeatureFlagScope.TENANT })
  @Column({ type: 'simple-enum', enum: FeatureFlagScope, default: FeatureFlagScope.TENANT })
  @IsEnum(FeatureFlagScope)
  scope: FeatureFlagScope;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  enabled: boolean;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  targeting?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  variants?: Record<string, any>;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  rolloutPercentage: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  @IsString()
  createdById?: string;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => TenantEntity, (tenant) => tenant.featureFlagList)
  @JoinColumn({ name: 'tenant_id' })
  tenant: TenantEntity;
}

@Entity('whitelabel_tenant_analytics')
@Index('IDX_whitelabel_tenant_analytics_tenant_id_date', ['tenantId', 'date'])
export class TenantAnalyticsEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ManyToOne(() => TenantEntity, (tenant) => tenant.analytics)
  @JoinColumn({ name: 'tenant_id' })
  tenant: TenantEntity;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'date', type: Date })
  date: Date;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  pageViews: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  uniqueVisitors: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  sessions: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  avgSessionDuration: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  bounceRate: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  apiRequests: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  apiErrors: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  activeUsers: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  newUsers: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  storageUsedBytes: number;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  bandwidthUsedBytes: number;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  topPages?: Record<string, number>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  topReferrers?: Record<string, number>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  devices?: Record<string, number>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  browsers?: Record<string, number>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  countries?: Record<string, number>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity('whitelabel_custom_pages')
@Index('IDX_whitelabel_custom_pages_tenant_id_slug', ['tenantId', 'slug'])
@Index('IDX_whitelabel_custom_pages_tenant_id_is_published', ['tenantId', 'isPublished'])
export class CustomPageEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column()
  @IsString()
  slug: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  content: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  seo?: Record<string, any>;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  isPublished: boolean;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  publishedAt?: Date;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  isSystem: boolean;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('whitelabel_webhooks')
@Index('IDX_whitelabel_webhooks_tenant_id_is_active', ['tenantId', 'isActive'])
export class WebhookEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column()
  @IsString()
  url: string;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  events: string[];

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  headers?: Record<string, any>;

  @ApiProperty()
  @Column({ default: true })
  @IsBoolean()
  isActive: boolean;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  retryCount: number;

  @ApiProperty()
  @Column({ default: 3 })
  @IsNumber()
  maxRetries: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  secret?: string;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  filter?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
  @OneToMany(() => WebhookDeliveryEntity, (delivery) => delivery.webhook)
  deliveries: WebhookDeliveryEntity[];

}

@Entity('whitelabel_webhook_deliveries')
@Index('IDX_whitelabel_webhook_deliveries_webhook_id_created_at', ['webhookId', 'createdAt'])
@Index('IDX_whitelabel_webhook_deliveries_tenant_id_status', ['tenantId', 'status'])
export class WebhookDeliveryEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'webhook_id' })
  webhookId: string;

  @ManyToOne(() => WebhookEntity, (webhook) => webhook.deliveries)
  @JoinColumn({ name: 'webhook_id' })
  webhook: WebhookEntity;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  event: string;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  @IsObject()
  payload: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: WebhookDeliveryStatus, default: WebhookDeliveryStatus.PENDING })
  @IsEnum(WebhookDeliveryStatus)
  status: WebhookDeliveryStatus;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  attempt: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  responseStatus?: number;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  responseBody?: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  error?: string;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  deliveredAt?: Date;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  nextRetryAt?: Date;
}


@Entity('whitelabel_billing_plans')
@Index('IDX_whitelabel_billing_plans_organization_id_is_active', ['organizationId', 'isActive'])
export class BillingPlanEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column()
  @IsString()
  name: string;

  @ApiProperty()
  @Column({ type: 'text', nullable: true })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @IsNumber()
  priceMonthly: number;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @IsNumber()
  priceYearly: number;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  features?: Record<string, any>;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  limits?: Record<string, any>;

  @ApiProperty()
  @Column({ default: true })
  @IsBoolean()
  isActive: boolean;

  @ApiProperty()
  @Column({ default: false })
  @IsBoolean()
  isPopular: boolean;

  @ApiProperty()
  @Column({ default: 0 })
  @IsNumber()
  sortOrder: number;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity('whitelabel_tenant_subscriptions')
@Index('IDX_whitelabel_tenant_subscriptions_tenant_id_status', ['tenantId', 'status'])
@Index('IDX_whitelabel_tenant_subscriptions_tenant_id_plan_id', ['tenantId', 'planId'])
export class TenantSubscriptionEntity {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty()
  @Column({ name: 'tenant_id' })
  tenantId: string;

  @ApiProperty()
  @Column({ name: 'organization_id' })
  organizationId: string;

  @ApiProperty()
  @Column({ name: 'plan_id' })
  planId: string;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: SubscriptionStatus, default: SubscriptionStatus.ACTIVE })
  @IsEnum(SubscriptionStatus)
  status: SubscriptionStatus;

  @ApiProperty()
  @Column({ type: 'simple-enum', enum: BillingInterval, default: BillingInterval.MONTHLY })
  @IsEnum(BillingInterval)
  billingInterval: BillingInterval;

  @ApiProperty()
  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @IsNumber()
  amount: number;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  trialEndsAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  currentPeriodStart?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  currentPeriodEnd?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  cancelledAt?: Date;

  @ApiProperty()
  @Column({ nullable: true })
  @IsOptional()
  endedAt?: Date;

  @ApiProperty()
  @Column({ type: 'simple-json', nullable: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty()
  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}



export { IsEnum, IsOptional, IsString, IsObject, IsNumber, IsBoolean } from 'class-validator';
