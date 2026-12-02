import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, Not, Raw, ILike } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  TenantEntity,
  TenantUserEntity,
  TenantThemeEntity,
  TenantEmailTemplateEntity,
  TenantFeatureFlagEntity,
  TenantAnalyticsEntity,
  CustomPageEntity,
  WebhookEntity,
  WebhookDeliveryEntity,
  BillingPlanEntity,
  TenantSubscriptionEntity,
  TenantStatus,
  ThemeMode,
  CustomDomainStatus,
  FeatureFlagScope,
  EmailTemplateType,
  TenantUserStatus,
  WebhookDeliveryStatus,
  SubscriptionStatus,
  BillingInterval,
} from '../entities/white-label.entity';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class WhiteLabelPlatformService {
  private readonly logger = new Logger(WhiteLabelPlatformService.name);

  constructor(
    @InjectRepository(TenantEntity)
    private readonly tenantRepository: Repository<TenantEntity>,

    @InjectRepository(TenantUserEntity)
    private readonly tenantUserRepository: Repository<TenantUserEntity>,

    @InjectRepository(TenantThemeEntity)
    private readonly themeRepository: Repository<TenantThemeEntity>,

    @InjectRepository(TenantEmailTemplateEntity)
    private readonly emailTemplateRepository: Repository<TenantEmailTemplateEntity>,

    @InjectRepository(TenantFeatureFlagEntity)
    private readonly featureFlagRepository: Repository<TenantFeatureFlagEntity>,

    @InjectRepository(TenantAnalyticsEntity)
    private readonly analyticsRepository: Repository<TenantAnalyticsEntity>,

    @InjectRepository(CustomPageEntity)
    private readonly customPageRepository: Repository<CustomPageEntity>,

    @InjectRepository(WebhookEntity)
    private readonly webhookRepository: Repository<WebhookEntity>,

    @InjectRepository(WebhookDeliveryEntity)
    private readonly webhookDeliveryRepository: Repository<WebhookDeliveryEntity>,

    @InjectRepository(BillingPlanEntity)
    private readonly billingPlanRepository: Repository<BillingPlanEntity>,

    @InjectRepository(TenantSubscriptionEntity)
    private readonly subscriptionRepository: Repository<TenantSubscriptionEntity>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== TENANT MANAGEMENT ====================

  async createTenant(
    organizationId: string,
    data: {
      subdomain: string;
      name: string;
      description?: string;
      customDomain?: string;
      logo?: Record<string, any>;
      favicon?: Record<string, any>;
      theme?: Record<string, any>;
      colors?: Record<string, any>;
      fonts?: Record<string, any>;
      emailSettings?: Record<string, any>;
      smtpConfig?: Record<string, any>;
      features?: Record<string, any>;
      featureFlags?: Record<string, any>;
      integrations?: Record<string, any>;
      apiConfig?: Record<string, any>;
      webhookConfig?: Record<string, any>;
      ssoConfig?: Record<string, any>;
      oauthConfig?: Record<string, any>;
      metadata?: Record<string, any>;
      trialDays?: number;
    },
    userId: string,
  ): Promise<TenantEntity> {
    // Check if subdomain is available
    const existingSubdomain = await this.tenantRepository.findOne({
      where: { subdomain: data.subdomain },
    });

    if (existingSubdomain) {
      throw new ConflictException(`Subdomain ${data.subdomain} is already taken`);
    }

    // Check custom domain if provided
    if (data.customDomain) {
      const existingDomain = await this.tenantRepository.findOne({
        where: { customDomain: data.customDomain },
      });

      if (existingDomain) {
        throw new ConflictException(`Custom domain ${data.customDomain} is already in use`);
      }
    }

    const tenant = this.tenantRepository.create({
      ...data,
      organizationId,
      status: TenantStatus.PENDING_SETUP,
      themeMode: ThemeMode.LIGHT,
      userCount: 0,
      activeUserCount: 0,
      apiRequestCount: 0,
      storageUsedBytes: 0,
      trialExpiresAt: data.trialDays ? new Date(Date.now() + data.trialDays * 24 * 60 * 60 * 1000) : null,
    });

    const saved = await this.tenantRepository.save(tenant);

    // Create default theme
    await this.createDefaultTheme(saved.id, organizationId);

    // Create default email templates
    await this.createDefaultEmailTemplates(saved.id, organizationId);

    // Create default feature flags
    await this.createDefaultFeatureFlags(saved.id, organizationId);

    this.eventEmitter.emit('whitelabel.tenant.created', {
      tenantId: saved.id,
      organizationId,
      userId,
    });

    this.logger.log(`Created tenant ${saved.id} with subdomain ${saved.subdomain}`);
    return saved;
  }

  async getTenant(id: string, organizationId: string): Promise<TenantEntity> {
    const tenant = await this.tenantRepository.findOne({
      where: { id, organizationId },
      relations: ['users', 'themes', 'emailTemplates', 'featureFlagList'],
    });

    if (!tenant) {
      throw new NotFoundException(`Tenant ${id} not found`);
    }

    return tenant;
  }

  async getTenantBySubdomain(subdomain: string): Promise<TenantEntity | null> {
    return this.tenantRepository.findOne({
      where: { subdomain },
      relations: ['themes', 'emailTemplates', 'featureFlagList'],
    });
  }

  async getTenantByCustomDomain(customDomain: string): Promise<TenantEntity | null> {
    return this.tenantRepository.findOne({
      where: { customDomain, customDomainStatus: CustomDomainStatus.ACTIVE },
      relations: ['themes', 'emailTemplates', 'featureFlagList'],
    });
  }

  async getTenants(organizationId: string, status?: TenantStatus): Promise<TenantEntity[]> {
    const qb = this.tenantRepository.createQueryBuilder('tenant')
      .where('tenant.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('tenant.status = :status', { status });

    return qb.orderBy('tenant.createdAt', 'DESC').getMany();
  }

  async updateTenant(
    id: string,
    organizationId: string,
    data: Partial<TenantEntity>,
    userId: string,
  ): Promise<TenantEntity> {
    const tenant = await this.getTenant(id, organizationId);

    // Prevent changing subdomain
    if (data.subdomain && data.subdomain !== tenant.subdomain) {
      throw new BadRequestException('Subdomain cannot be changed');
    }

    // Check custom domain availability if changing
    if (data.customDomain && data.customDomain !== tenant.customDomain) {
      const existingDomain = await this.tenantRepository.findOne({
        where: { customDomain: data.customDomain },
      });

      if (existingDomain && existingDomain.id !== id) {
        throw new ConflictException(`Custom domain ${data.customDomain} is already in use`);
      }

      data.customDomainStatus = CustomDomainStatus.PENDING;
      data.customDomainVerifiedAt = null;
    }

    Object.assign(tenant, data);
    const saved = await this.tenantRepository.save(tenant);

    this.eventEmitter.emit('whitelabel.tenant.updated', {
      tenantId: saved.id,
      organizationId,
      userId,
      changes: data,
    });

    return saved;
  }

  async deleteTenant(id: string, organizationId: string, userId: string): Promise<void> {
    const tenant = await this.getTenant(id, organizationId);
    await this.tenantRepository.remove(tenant);

    this.eventEmitter.emit('whitelabel.tenant.deleted', {
      tenantId: id,
      organizationId,
      userId,
    });
  }

  async activateTenant(id: string, organizationId: string, userId: string): Promise<TenantEntity> {
    const tenant = await this.getTenant(id, organizationId);
    tenant.status = TenantStatus.ACTIVE;
    return this.tenantRepository.save(tenant);
  }

  async suspendTenant(id: string, organizationId: string, userId: string): Promise<TenantEntity> {
    const tenant = await this.getTenant(id, organizationId);
    tenant.status = TenantStatus.SUSPENDED;
    return this.tenantRepository.save(tenant);
  }

  // ==================== CUSTOM DOMAIN MANAGEMENT ====================

  async verifyCustomDomain(id: string, organizationId: string): Promise<{ verified: boolean; records: any }> {
    const tenant = await this.getTenant(id, organizationId);

    if (!tenant.customDomain) {
      throw new BadRequestException('No custom domain configured');
    }

    // This would verify DNS records
    // For now, return mock verification
    const records = {
      cname: { expected: `${tenant.subdomain}.indnetglobal.com`, found: null },
      txt: { expected: `indnetglobal-verification=${tenant.id}`, found: null },
    };

    // In production, this would actually check DNS
    const verified = true; // Mock

    if (verified) {
      tenant.customDomainStatus = CustomDomainStatus.ACTIVE;
      tenant.customDomainVerifiedAt = new Date();
      await this.tenantRepository.save(tenant);

      this.eventEmitter.emit('whitelabel.domain.verified', {
        tenantId: id,
        organizationId,
        domain: tenant.customDomain,
      });
    } else {
      tenant.customDomainStatus = CustomDomainStatus.FAILED;
      await this.tenantRepository.save(tenant);
    }

    return { verified, records };
  }

  async getCustomDomainInstructions(id: string, organizationId: string): Promise<any> {
    const tenant = await this.getTenant(id, organizationId);

    if (!tenant.customDomain) {
      throw new BadRequestException('No custom domain configured');
    }

    return {
      domain: tenant.customDomain,
      records: [
        {
          type: 'CNAME',
          name: tenant.customDomain.replace(/\..*/, ''), // subdomain
          value: `${tenant.subdomain}.indnetglobal.com`,
          ttl: 3600,
        },
        {
          type: 'TXT',
          name: '_indnetglobal-verification',
          value: `indnetglobal-verification=${tenant.id}`,
          ttl: 3600,
        },
      ],
      ssl: {
        provider: 'Let\'s Encrypt',
        autoRenew: true,
      },
    };
  }

  // ==================== THEME MANAGEMENT ====================

  private async createDefaultTheme(tenantId: string, organizationId: string): Promise<TenantThemeEntity> {
    const theme = this.themeRepository.create({
      tenantId,
      organizationId,
      name: 'Default',
      description: 'Default theme',
      config: {
        borderRadius: '8px',
        spacing: '16px',
        fontSize: '14px',
      },
      colors: {
        primary: '#3b82f6',
        secondary: '#64748b',
        success: '#10b981',
        warning: '#f59e0b',
        error: '#ef4444',
        background: '#ffffff',
        surface: '#f8fafc',
        text: '#1e293b',
        textSecondary: '#64748b',
        border: '#e2e8f0',
      },
      fonts: {
        heading: 'Inter, system-ui, sans-serif',
        body: 'Inter, system-ui, sans-serif',
        mono: 'JetBrains Mono, monospace',
      },
      components: {},
      isDefault: true,
      isSystem: true,
    });

    return this.themeRepository.save(theme);
  }

  async createTheme(
    tenantId: string,
    organizationId: string,
    data: {
      name: string;
      description?: string;
      config?: Record<string, any>;
      colors?: Record<string, any>;
      fonts?: Record<string, any>;
      components?: Record<string, any>;
      isDefault?: boolean;
    },
    userId: string,
  ): Promise<TenantThemeEntity> {
    await this.getTenant(tenantId, organizationId);

    // If setting as default, unset other defaults
    if (data.isDefault) {
      await this.themeRepository
        .createQueryBuilder()
        .update(TenantThemeEntity)
        .set({ isDefault: false })
        .where('tenantId = :tenantId', { tenantId })
        .execute();
    }

    const theme = this.themeRepository.create({
      ...data,
      tenantId,
      organizationId,
      isDefault: data.isDefault || false,
      isSystem: false,
    });

    return this.themeRepository.save(theme);
  }

  async getThemes(tenantId: string, organizationId: string): Promise<TenantThemeEntity[]> {
    await this.getTenant(tenantId, organizationId);
    return this.themeRepository.find({
      where: { tenantId },
      order: { isDefault: 'DESC', createdAt: 'DESC' },
    });
  }

  async getTheme(id: string, tenantId: string, organizationId: string): Promise<TenantThemeEntity> {
    const theme = await this.themeRepository.findOne({
      where: { id, tenantId },
    });

    if (!theme) {
      throw new NotFoundException(`Theme ${id} not found`);
    }

    return theme;
  }

  async updateTheme(
    id: string,
    tenantId: string,
    organizationId: string,
    data: Partial<TenantThemeEntity>,
    userId: string,
  ): Promise<TenantThemeEntity> {
    const theme = await this.getTheme(id, tenantId, organizationId);

    // If setting as default, unset other defaults
    if (data.isDefault) {
      await this.themeRepository
        .createQueryBuilder()
        .update(TenantThemeEntity)
        .set({ isDefault: false })
        .where('tenantId = :tenantId', { tenantId })
        .andWhere('id != :id', { id })
        .execute();
    }

    Object.assign(theme, data);
    return this.themeRepository.save(theme);
  }

  async deleteTheme(id: string, tenantId: string, organizationId: string): Promise<void> {
    const theme = await this.getTheme(id, tenantId, organizationId);

    if (theme.isSystem) {
      throw new BadRequestException('Cannot delete system theme');
    }

    if (theme.isDefault) {
      throw new BadRequestException('Cannot delete default theme. Set another theme as default first.');
    }

    await this.themeRepository.remove(theme);
  }

  async getActiveTheme(tenantId: string): Promise<TenantThemeEntity | null> {
    return this.themeRepository.findOne({
      where: { tenantId, isDefault: true },
    });
  }

  // ==================== EMAIL TEMPLATE MANAGEMENT ====================

  private async createDefaultEmailTemplates(tenantId: string, organizationId: string): Promise<void> {
    const defaultTemplates = [
      {
        name: 'Welcome Email',
        type: EmailTemplateType.WELCOME,
        subject: 'Welcome to {{tenantName}}!',
        htmlContent: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: {{primaryColor}};">Welcome to {{tenantName}}!</h1>
            <p>Hi {{firstName}},</p>
            <p>Welcome to {{tenantName}}. We're excited to have you on board!</p>
            <p><a href="{{loginUrl}}" style="background-color: {{primaryColor}}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">Get Started</a></p>
            <p>If you have any questions, feel free to reach out to our support team.</p>
            <p>Best regards,<br>The {{tenantName}} Team</p>
          </div>
        `,
        textContent: 'Welcome to {{tenantName}}! Hi {{firstName}}, Welcome to {{tenantName}}. We\'re excited to have you on board! Get started: {{loginUrl}} Best regards, The {{tenantName}} Team',
        variables: ['tenantName', 'firstName', 'loginUrl', 'primaryColor'],
        isDefault: true,
      },
      {
        name: 'Password Reset',
        type: EmailTemplateType.PASSWORD_RESET,
        subject: 'Reset your password for {{tenantName}}',
        htmlContent: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: {{primaryColor}};">Reset Your Password</h1>
            <p>Hi {{firstName}},</p>
            <p>You requested a password reset for your {{tenantName}} account.</p>
            <p><a href="{{resetUrl}}" style="background-color: {{primaryColor}}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">Reset Password</a></p>
            <p>This link will expire in 1 hour. If you didn't request this, please ignore this email.</p>
            <p>Best regards,<br>The {{tenantName}} Team</p>
          </div>
        `,
        textContent: 'Reset your password for {{tenantName}}. Hi {{firstName}}, You requested a password reset. Reset: {{resetUrl}} Expires in 1 hour. Best regards, The {{tenantName}} Team',
        variables: ['tenantName', 'firstName', 'resetUrl', 'primaryColor'],
        isDefault: true,
      },
      {
        name: 'Email Verification',
        type: EmailTemplateType.EMAIL_VERIFICATION,
        subject: 'Verify your email for {{tenantName}}',
        htmlContent: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: {{primaryColor}};">Verify Your Email</h1>
            <p>Hi {{firstName}},</p>
            <p>Please verify your email address for {{tenantName}}.</p>
            <p><a href="{{verifyUrl}}" style="background-color: {{primaryColor}}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">Verify Email</a></p>
            <p>This link will expire in 24 hours.</p>
            <p>Best regards,<br>The {{tenantName}} Team</p>
          </div>
        `,
        textContent: 'Verify your email for {{tenantName}}. Hi {{firstName}}, Please verify your email. Verify: {{verifyUrl}} Expires in 24 hours. Best regards, The {{tenantName}} Team',
        variables: ['tenantName', 'firstName', 'verifyUrl', 'primaryColor'],
        isDefault: true,
      },
      {
        name: 'Invitation',
        type: EmailTemplateType.INVITATION,
        subject: 'You\'ve been invited to {{tenantName}}',
        htmlContent: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h1 style="color: {{primaryColor}};">Invitation to {{tenantName}}</h1>
            <p>Hi {{firstName}},</p>
            <p>{{inviterName}} has invited you to join {{tenantName}}.</p>
            <p><a href="{{acceptUrl}}" style="background-color: {{primaryColor}}; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px;">Accept Invitation</a></p>
            <p>This invitation will expire in 7 days.</p>
            <p>Best regards,<br>The {{tenantName}} Team</p>
          </div>
        `,
        textContent: 'Invitation to {{tenantName}}. Hi {{firstName}}, {{inviterName}} invited you to join. Accept: {{acceptUrl}} Expires in 7 days. Best regards, The {{tenantName}} Team',
        variables: ['tenantName', 'firstName', 'inviterName', 'acceptUrl', 'primaryColor'],
        isDefault: true,
      },
    ];

    for (const template of defaultTemplates) {
      const entity = this.emailTemplateRepository.create({
        ...template,
        tenantId,
        organizationId,
      });
      await this.emailTemplateRepository.save(entity);
    }
  }

  async createEmailTemplate(
    tenantId: string,
    organizationId: string,
    data: {
      name: string;
      type: EmailTemplateType;
      subject: string;
      htmlContent: string;
      textContent?: string;
      variables?: Record<string, any>;
      isDefault?: boolean;
    },
    userId: string,
  ): Promise<TenantEmailTemplateEntity> {
    await this.getTenant(tenantId, organizationId);

    const template = this.emailTemplateRepository.create({
      ...data,
      tenantId,
      organizationId,
      isDefault: data.isDefault || false,
    });

    return this.emailTemplateRepository.save(template);
  }

  async getEmailTemplates(tenantId: string, organizationId: string): Promise<TenantEmailTemplateEntity[]> {
    await this.getTenant(tenantId, organizationId);
    return this.emailTemplateRepository.find({
      where: { tenantId },
      order: { type: 'ASC', createdAt: 'DESC' },
    });
  }

  async getEmailTemplate(id: string, tenantId: string, organizationId: string): Promise<TenantEmailTemplateEntity> {
    const template = await this.emailTemplateRepository.findOne({
      where: { id, tenantId },
    });

    if (!template) {
      throw new NotFoundException(`Email template ${id} not found`);
    }

    return template;
  }

  async updateEmailTemplate(
    id: string,
    tenantId: string,
    organizationId: string,
    data: Partial<TenantEmailTemplateEntity>,
    userId: string,
  ): Promise<TenantEmailTemplateEntity> {
    const template = await this.getEmailTemplate(id, tenantId, organizationId);
    Object.assign(template, data);
    return this.emailTemplateRepository.save(template);
  }

  async deleteEmailTemplate(id: string, tenantId: string, organizationId: string): Promise<void> {
    const template = await this.getEmailTemplate(id, tenantId, organizationId);

    if (template.isDefault) {
      throw new BadRequestException('Cannot delete default email template');
    }

    await this.emailTemplateRepository.remove(template);
  }

  async renderEmailTemplate(
    tenantId: string,
    type: EmailTemplateType,
    variables: Record<string, any>,
  ): Promise<{ subject: string; htmlContent: string; textContent?: string }> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    const template = await this.emailTemplateRepository.findOne({
      where: { tenantId, type },
    });

    if (!template) {
      throw new NotFoundException(`Email template for type ${type} not found`);
    }

    // Merge tenant variables with provided variables
    const mergedVariables = {
      tenantName: tenant.name,
      primaryColor: tenant.theme?.colors?.primary || '#3b82f6',
      ...variables,
    };

    const render = (content: string) => {
      return content.replace(/\{\{(\w+)\}\}/g, (match, key) => {
        return mergedVariables[key] || match;
      });
    };

    return {
      subject: render(template.subject),
      htmlContent: render(template.htmlContent),
      textContent: template.textContent ? render(template.textContent) : undefined,
    };
  }

  // ==================== FEATURE FLAGS ====================

  private async createDefaultFeatureFlags(tenantId: string, organizationId: string): Promise<void> {
    const defaultFlags = [
      { key: 'dark_mode', name: 'Dark Mode', description: 'Enable dark mode toggle', enabled: true, rolloutPercentage: 100 },
      { key: 'analytics', name: 'Analytics', description: 'Enable analytics dashboard', enabled: true, rolloutPercentage: 100 },
      { key: 'api_access', name: 'API Access', description: 'Enable API access for users', enabled: false, rolloutPercentage: 0 },
      { key: 'webhooks', name: 'Webhooks', description: 'Enable webhook integrations', enabled: false, rolloutPercentage: 0 },
      { key: 'sso', name: 'Single Sign-On', description: 'Enable SSO authentication', enabled: false, rolloutPercentage: 0 },
      { key: 'custom_domain', name: 'Custom Domain', description: 'Allow custom domains', enabled: true, rolloutPercentage: 100 },
      { key: 'white_label', name: 'White Label', description: 'Enable white-label features', enabled: true, rolloutPercentage: 100 },
    ];

    for (const flag of defaultFlags) {
      const entity = this.featureFlagRepository.create({
        ...flag,
        tenantId,
        organizationId,
        scope: FeatureFlagScope.TENANT,
        targeting: {},
        variants: {},
      });
      await this.featureFlagRepository.save(entity);
    }
  }

  async createFeatureFlag(
    tenantId: string,
    organizationId: string,
    data: {
      key: string;
      name?: string;
      description?: string;
      scope?: FeatureFlagScope;
      enabled?: boolean;
      targeting?: Record<string, any>;
      variants?: Record<string, any>;
      rolloutPercentage?: number;
    },
    userId: string,
  ): Promise<TenantFeatureFlagEntity> {
    await this.getTenant(tenantId, organizationId);

    // Check if key already exists
    const existing = await this.featureFlagRepository.findOne({
      where: { tenantId, key: data.key },
    });

    if (existing) {
      throw new ConflictException(`Feature flag with key ${data.key} already exists`);
    }

    const flag = this.featureFlagRepository.create({
      ...data,
      tenantId,
      organizationId,
      scope: data.scope || FeatureFlagScope.TENANT,
      enabled: data.enabled ?? false,
      rolloutPercentage: data.rolloutPercentage ?? 0,
      targeting: data.targeting || {},
      variants: data.variants || {},
      createdById: userId,
    });

    return this.featureFlagRepository.save(flag);
  }

  async getFeatureFlags(tenantId: string, organizationId: string): Promise<TenantFeatureFlagEntity[]> {
    await this.getTenant(tenantId, organizationId);
    return this.featureFlagRepository.find({
      where: { tenantId },
      order: { key: 'ASC' },
    });
  }

  async getFeatureFlag(id: string, tenantId: string, organizationId: string): Promise<TenantFeatureFlagEntity> {
    const flag = await this.featureFlagRepository.findOne({
      where: { id, tenantId },
    });

    if (!flag) {
      throw new NotFoundException(`Feature flag ${id} not found`);
    }

    return flag;
  }

  async updateFeatureFlag(
    id: string,
    tenantId: string,
    organizationId: string,
    data: Partial<TenantFeatureFlagEntity>,
    userId: string,
  ): Promise<TenantFeatureFlagEntity> {
    const flag = await this.getFeatureFlag(id, tenantId, organizationId);
    Object.assign(flag, data);
    return this.featureFlagRepository.save(flag);
  }

  async deleteFeatureFlag(id: string, tenantId: string, organizationId: string): Promise<void> {
    const flag = await this.getFeatureFlag(id, tenantId, organizationId);
    await this.featureFlagRepository.remove(flag);
  }

  async evaluateFeatureFlag(
    tenantId: string,
    key: string,
    context: {
      userId?: string;
      userEmail?: string;
      userRoles?: string[];
      customAttributes?: Record<string, any>;
    } = {},
  ): Promise<{ enabled: boolean; variant?: string; value?: any }> {
    const flag = await this.featureFlagRepository.findOne({
      where: { tenantId, key },
    });

    if (!flag) {
      return { enabled: false };
    }

    if (!flag.enabled) {
      return { enabled: false };
    }

    // Check targeting rules
    if (flag.targeting && Object.keys(flag.targeting).length > 0) {
      const matches = this.evaluateTargeting(flag.targeting, context);
      if (!matches) {
        return { enabled: false };
      }
    }

    // Check rollout percentage
    if (flag.rolloutPercentage < 100) {
      const hash = this.hashContext(context.userId || context.userEmail || 'anonymous');
      const bucket = hash % 100;
      if (bucket >= flag.rolloutPercentage) {
        return { enabled: false };
      }
    }

    // Determine variant
    let variant: string | undefined;
    let value: any;

    if (flag.variants && Object.keys(flag.variants).length > 0) {
      const variants = Object.entries(flag.variants);
      const hash = this.hashContext(context.userId || context.userEmail || 'anonymous');
      const index = hash % variants.length;
      variant = variants[index][0];
      value = variants[index][1];
    }

    return { enabled: true, variant, value };
  }

  private evaluateTargeting(targeting: Record<string, any>, context: any): boolean {
    // Simple targeting evaluation
    for (const [key, value] of Object.entries(targeting)) {
      if (key === 'userIds' && Array.isArray(value)) {
        if (!context.userId || !value.includes(context.userId)) return false;
      }
      if (key === 'emails' && Array.isArray(value)) {
        if (!context.userEmail || !value.includes(context.userEmail)) return false;
      }
      if (key === 'roles' && Array.isArray(value)) {
        if (!context.userRoles || !value.some((r: string) => context.userRoles.includes(r))) return false;
      }
      if (key === 'attributes' && typeof value === 'object') {
        for (const [attrKey, attrValue] of Object.entries(value)) {
          if (context.customAttributes?.[attrKey] !== attrValue) return false;
        }
      }
    }
    return true;
  }

  private hashContext(input: string): number {
    return parseInt(crypto.createHash('md5').update(input).digest('hex').slice(0, 8), 16);
  }

  // ==================== TENANT USERS ====================

  async inviteUser(
    tenantId: string,
    organizationId: string,
    data: {
      email: string;
      firstName?: string;
      lastName?: string;
      roles?: string[];
      permissions?: Record<string, any>;
    },
    userId: string,
  ): Promise<TenantUserEntity> {
    const tenant = await this.getTenant(tenantId, organizationId);

    // Check if user already exists
    const existing = await this.tenantUserRepository.findOne({
      where: { tenantId, email: data.email },
    });

    if (existing) {
      throw new ConflictException('User with this email already exists in tenant');
    }

    const tenantUser = this.tenantUserRepository.create({
      ...data,
      tenantId,
      organizationId,
      status: TenantUserStatus.INVITED,
      invitedAt: new Date(),
      invitedById: userId,
    });

    const saved = await this.tenantUserRepository.save(tenantUser);

    // Send invitation email
    await this.sendInvitationEmail(saved, tenant);

    // Update tenant user count
    tenant.userCount += 1;
    await this.tenantRepository.save(tenant);

    return saved;
  }

  async getTenantUsers(tenantId: string, organizationId: string): Promise<TenantUserEntity[]> {
    await this.getTenant(tenantId, organizationId);
    return this.tenantUserRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async updateTenantUser(
    tenantId: string,
    userId: string,
    organizationId: string,
    data: Partial<TenantUserEntity>,
    currentUserId: string,
  ): Promise<TenantUserEntity> {
    const tenantUser = await this.tenantUserRepository.findOne({
      where: { id: userId, tenantId },
    });

    if (!tenantUser) {
      throw new NotFoundException(`Tenant user ${userId} not found`);
    }

    Object.assign(tenantUser, data);
    return this.tenantUserRepository.save(tenantUser);
  }

  async removeTenantUser(tenantId: string, userId: string, organizationId: string): Promise<void> {
    const tenantUser = await this.tenantUserRepository.findOne({
      where: { id: userId, tenantId },
    });

    if (!tenantUser) {
      throw new NotFoundException(`Tenant user ${userId} not found`);
    }

    await this.tenantUserRepository.remove(tenantUser);

    // Update tenant user count
    const tenant = await this.getTenant(tenantId, organizationId);
    tenant.userCount = Math.max(0, tenant.userCount - 1);
    await this.tenantRepository.save(tenant);
  }

  private async sendInvitationEmail(tenantUser: TenantUserEntity, tenant: TenantEntity): Promise<void> {
    // This would send the invitation email using the email template
    this.logger.log(`Sending invitation email to ${tenantUser.email} for tenant ${tenant.name}`);
  }

  // ==================== CUSTOM PAGES ====================

  async createCustomPage(
    tenantId: string,
    organizationId: string,
    data: {
      name: string;
      slug: string;
      description?: string;
      content: Record<string, any>;
      seo?: Record<string, any>;
    },
    userId: string,
  ): Promise<CustomPageEntity> {
    await this.getTenant(tenantId, organizationId);

    // Check if slug is available
    const existing = await this.customPageRepository.findOne({
      where: { tenantId, slug: data.slug },
    });

    if (existing) {
      throw new ConflictException(`Page with slug ${data.slug} already exists`);
    }

    const page = this.customPageRepository.create({
      ...data,
      tenantId,
      organizationId,
      isPublished: false,
      isSystem: false,
    });

    return this.customPageRepository.save(page);
  }

  async getCustomPages(tenantId: string, organizationId: string): Promise<CustomPageEntity[]> {
    await this.getTenant(tenantId, organizationId);
    return this.customPageRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async getCustomPage(id: string, tenantId: string, organizationId: string): Promise<CustomPageEntity> {
    const page = await this.customPageRepository.findOne({
      where: { id, tenantId },
    });

    if (!page) {
      throw new NotFoundException(`Custom page ${id} not found`);
    }

    return page;
  }

  async getCustomPageBySlug(slug: string, tenantId: string): Promise<CustomPageEntity | null> {
    return this.customPageRepository.findOne({
      where: { tenantId, slug, isPublished: true },
    });
  }

  async updateCustomPage(
    id: string,
    tenantId: string,
    organizationId: string,
    data: Partial<CustomPageEntity>,
    userId: string,
  ): Promise<CustomPageEntity> {
    const page = await this.getCustomPage(id, tenantId, organizationId);

    // Check slug uniqueness if changing
    if (data.slug && data.slug !== page.slug) {
      const existing = await this.customPageRepository.findOne({
        where: { tenantId, slug: data.slug },
      });

      if (existing && existing.id !== id) {
        throw new ConflictException(`Page with slug ${data.slug} already exists`);
      }
    }

    Object.assign(page, data);
    return this.customPageRepository.save(page);
  }

  async publishCustomPage(id: string, tenantId: string, organizationId: string): Promise<CustomPageEntity> {
    const page = await this.getCustomPage(id, tenantId, organizationId);
    page.isPublished = true;
    page.publishedAt = new Date();
    return this.customPageRepository.save(page);
  }

  async unpublishCustomPage(id: string, tenantId: string, organizationId: string): Promise<CustomPageEntity> {
    const page = await this.getCustomPage(id, tenantId, organizationId);
    page.isPublished = false;
    return this.customPageRepository.save(page);
  }

  async deleteCustomPage(id: string, tenantId: string, organizationId: string): Promise<void> {
    const page = await this.getCustomPage(id, tenantId, organizationId);

    if (page.isSystem) {
      throw new BadRequestException('Cannot delete system page');
    }

    await this.customPageRepository.remove(page);
  }

  // ==================== WEBHOOKS ====================

  async createWebhook(
    tenantId: string,
    organizationId: string,
    data: {
      name: string;
      url: string;
      events: string[];
      headers?: Record<string, any>;
      maxRetries?: number;
      secret?: string;
      filter?: Record<string, any>;
    },
    userId: string,
  ): Promise<WebhookEntity> {
    await this.getTenant(tenantId, organizationId);

    const secret = data.secret || crypto.randomBytes(32).toString('hex');

    const webhook = this.webhookRepository.create({
      ...data,
      tenantId,
      organizationId,
      secret,
      maxRetries: data.maxRetries || 3,
      isActive: true,
    });

    return this.webhookRepository.save(webhook);
  }

  async getWebhooks(tenantId: string, organizationId: string): Promise<WebhookEntity[]> {
    await this.getTenant(tenantId, organizationId);
    return this.webhookRepository.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async triggerWebhook(
    tenantId: string,
    event: string,
    payload: Record<string, any>,
  ): Promise<void> {
    const webhooks = await this.webhookRepository.find({
      where: { tenantId, isActive: true, events: In([event]) },
    });

    for (const webhook of webhooks) {
      // Check filter
      if (webhook.filter && !this.matchesFilter(webhook.filter, payload)) {
        continue;
      }

      const delivery = this.webhookDeliveryRepository.create({
        webhookId: webhook.id,
        tenantId,
        organizationId: webhook.organizationId,
        event,
        payload,
        status: WebhookDeliveryStatus.PENDING,
        attempt: 0,
      });

      await this.webhookDeliveryRepository.save(delivery);

      // Deliver asynchronously
      this.deliverWebhook(delivery.id, webhook);
    }
  }

  private matchesFilter(filter: Record<string, any>, payload: Record<string, any>): boolean {
    // Simple filter matching
    for (const [key, value] of Object.entries(filter)) {
      if (payload[key] !== value) return false;
    }
    return true;
  }

  private async deliverWebhook(deliveryId: string, webhook: WebhookEntity): Promise<void> {
    const delivery = await this.webhookDeliveryRepository.findOne({ where: { id: deliveryId } });
    if (!delivery) return;

    delivery.status = WebhookDeliveryStatus.RETRYING;
    delivery.attempt += 1;
    await this.webhookDeliveryRepository.save(delivery);

    try {
      // This would make the actual HTTP request
      // For now, simulate delivery
      await new Promise(resolve => setTimeout(resolve, 100));

      delivery.status = WebhookDeliveryStatus.DELIVERED;
      delivery.deliveredAt = new Date();
      delivery.responseStatus = 200;
      delivery.responseBody = 'OK';
    } catch (error) {
      delivery.error = error.message;
      delivery.responseStatus = 0;

      if (delivery.attempt >= webhook.maxRetries) {
        delivery.status = WebhookDeliveryStatus.FAILED;
      } else {
        delivery.status = WebhookDeliveryStatus.PENDING;
        delivery.nextRetryAt = new Date(Date.now() + Math.pow(2, delivery.attempt) * 60 * 1000); // Exponential backoff
      }
    }

    await this.webhookDeliveryRepository.save(delivery);
  }

  // ==================== ANALYTICS ====================

  async trackAnalytics(
    tenantId: string,
    data: {
      date: Date;
      pageViews?: number;
      uniqueVisitors?: number;
      sessions?: number;
      avgSessionDuration?: number;
      bounceRate?: number;
      apiRequests?: number;
      apiErrors?: number;
      activeUsers?: number;
      newUsers?: number;
      storageUsedBytes?: number;
      bandwidthUsedBytes?: number;
      topPages?: Record<string, number>;
      topReferrers?: Record<string, number>;
      devices?: Record<string, number>;
      browsers?: Record<string, number>;
      countries?: Record<string, number>;
    },
  ): Promise<TenantAnalyticsEntity> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    const analytics = this.analyticsRepository.create({
      ...data,
      tenantId,
      organizationId: tenant.organizationId,
    });

    return this.analyticsRepository.save(analytics);
  }

  async getAnalytics(
    tenantId: string,
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<TenantAnalyticsEntity[]> {
    await this.getTenant(tenantId, organizationId);
    return this.analyticsRepository.find({
      where: {
        tenantId,
        date: Between(startDate, endDate),
      },
      order: { date: 'ASC' },
    });
  }

  // ==================== BILLING ====================

  async createBillingPlan(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      priceMonthly: number;
      priceYearly: number;
      features?: Record<string, any>;
      limits?: Record<string, any>;
      isPopular?: boolean;
      sortOrder?: number;
    },
  ): Promise<BillingPlanEntity> {
    const plan = this.billingPlanRepository.create({
      ...data,
      organizationId,
      isActive: true,
      isPopular: data.isPopular || false,
      sortOrder: data.sortOrder || 0,
    });

    return this.billingPlanRepository.save(plan);
  }

  async getBillingPlans(organizationId: string): Promise<BillingPlanEntity[]> {
    return this.billingPlanRepository.find({
      where: { organizationId, isActive: true },
      order: { sortOrder: 'ASC', priceMonthly: 'ASC' },
    });
  }

  async createSubscription(
    tenantId: string,
    organizationId: string,
    data: {
      planId: string;
      billingInterval?: BillingInterval;
      trialDays?: number;
    },
  ): Promise<TenantSubscriptionEntity> {
    const tenant = await this.getTenant(tenantId, organizationId);
    const plan = await this.billingPlanRepository.findOne({
      where: { id: data.planId, organizationId },
    });

    if (!plan) {
      throw new NotFoundException(`Billing plan ${data.planId} not found`);
    }

    const billingInterval = data.billingInterval || BillingInterval.MONTHLY;
    const amount = billingInterval === BillingInterval.YEARLY ? plan.priceYearly : plan.priceMonthly;

    const subscription = this.subscriptionRepository.create({
      tenantId,
      organizationId,
      planId: plan.id,
      billingInterval,
      amount,
      status: data.trialDays ? SubscriptionStatus.TRIALING : SubscriptionStatus.ACTIVE,
      trialEndsAt: data.trialDays ? new Date(Date.now() + data.trialDays * 24 * 60 * 60 * 1000) : null,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + (billingInterval === BillingInterval.YEARLY ? 365 : 30) * 24 * 60 * 60 * 1000),
    });

    const saved = await this.subscriptionRepository.save(subscription);

    // Update tenant status
    if (tenant.status === TenantStatus.TRIAL || tenant.status === TenantStatus.PENDING_SETUP) {
      tenant.status = data.trialDays ? TenantStatus.TRIAL : TenantStatus.ACTIVE;
      tenant.subscriptionExpiresAt = subscription.currentPeriodEnd;
      await this.tenantRepository.save(tenant);
    }

    return saved;
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async checkTrialExpirations(): Promise<void> {
    this.logger.log('Checking trial expirations...');

    const expiringTenants = await this.tenantRepository.find({
      where: {
        status: In([TenantStatus.TRIAL]),
        trialExpiresAt: LessThanOrEqual(new Date(Date.now() + 3 * 24 * 60 * 60 * 1000)), // Expiring in 3 days
      },
    });

    for (const tenant of expiringTenants) {
      // Send notification
      this.eventEmitter.emit('whitelabel.trial.expiring', {
        tenantId: tenant.id,
        organizationId: tenant.organizationId,
        expiresAt: tenant.trialExpiresAt,
      });
    }

    // Expire trials
    const expiredTenants = await this.tenantRepository.find({
      where: {
        status: TenantStatus.TRIAL,
        trialExpiresAt: LessThanOrEqual(new Date()),
      },
    });

    for (const tenant of expiredTenants) {
      tenant.status = TenantStatus.EXPIRED;
      await this.tenantRepository.save(tenant);

      this.eventEmitter.emit('whitelabel.trial.expired', {
        tenantId: tenant.id,
        organizationId: tenant.organizationId,
      });
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async retryFailedWebhooks(): Promise<void> {
    const deliveries = await this.webhookDeliveryRepository.find({
      where: {
        status: WebhookDeliveryStatus.PENDING,
        nextRetryAt: LessThanOrEqual(new Date()),
      },
      relations: ['webhook'],
      take: 50,
    });

    for (const delivery of deliveries) {
      await this.deliverWebhook(delivery.id, delivery.webhook);
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async aggregateDailyAnalytics(): Promise<void> {
    this.logger.log('Aggregating daily analytics...');
    // This would aggregate analytics data
  }
}