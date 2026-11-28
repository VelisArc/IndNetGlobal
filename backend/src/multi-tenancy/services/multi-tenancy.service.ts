import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { resolveTxt } from 'node:dns/promises';
import { domainToASCII } from 'node:url';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, IsNull, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Tenant } from '../entities/tenant.entity';
import { TenantFeature } from '../entities/tenant-feature.entity';
import { TenantDomain } from '../entities/tenant-domain.entity';
import { TenantUsage } from '../entities/tenant-usage.entity';
import { TenantInvitation } from '../entities/tenant-invitation.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { TenantStatus, TenantTier, TenantIsolationLevel } from '../entities/tenant.entity';
import { TenantFeatureType, TenantFeatureStatus } from '../entities/tenant-feature.entity';
import { TenantDomainStatus, TenantDomainType } from '../entities/tenant-domain.entity';
import { TenantUsageMetricType } from '../entities/tenant-usage.entity';
import { TenantInvitationStatus, TenantInvitationRole } from '../entities/tenant-invitation.entity';
import * as crypto from 'crypto';

export interface TenantFilters {
  status?: TenantStatus[];
  tier?: TenantTier[];
  isolation_level?: TenantIsolationLevel[];
  search?: string;
  page?: number;
  limit?: number;
}

export interface FeatureFilters {
  tenant_id?: string;
  type?: TenantFeatureType[];
  status?: TenantFeatureStatus[];
  page?: number;
  limit?: number;
}

export interface DomainFilters {
  tenant_id?: string;
  status?: TenantDomainStatus[];
  type?: TenantDomainType[];
  page?: number;
  limit?: number;
}

export interface UsageFilters {
  tenant_id?: string;
  metric_type?: TenantUsageMetricType[];
  period_start?: Date;
  period_end?: Date;
  page?: number;
  limit?: number;
}

@Injectable()
export class MultiTenancyService {
  private readonly logger = new Logger(MultiTenancyService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(TenantFeature)
    private readonly featureRepo: Repository<TenantFeature>,
    @InjectRepository(TenantDomain)
    private readonly domainRepo: Repository<TenantDomain>,
    @InjectRepository(TenantUsage)
    private readonly usageRepo: Repository<TenantUsage>,
    @InjectRepository(TenantInvitation)
    private readonly invitationRepo: Repository<TenantInvitation>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ==================== Tenant Management ====================

  async createTenant(
    organizationId: string,
    data: {
      name: string;
      subdomain: string;
      custom_domain?: string;
      description?: string;
      tier?: TenantTier;
      isolation_level?: TenantIsolationLevel;
      owner_user_id?: string;
      branding?: Tenant['branding'];
      settings?: Tenant['settings'];
      limits?: Tenant['limits'];
      trial_days?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<Tenant> {
    const org = await this.orgRepo.findOneBy({ id: organizationId });
    if (!org) throw new NotFoundException('Organization not found');

    const subdomain = typeof data.subdomain === 'string' ? data.subdomain.trim().toLowerCase() : '';
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(subdomain)) {
      throw new BadRequestException('Subdomain must be a valid DNS label');
    }
    const customDomain = data.custom_domain ? this.normalizeDomain(data.custom_domain) : undefined;

    // Check subdomain uniqueness
    const existingSubdomain = await this.tenantRepo.findOne({
      where: { organization_id: organizationId, subdomain },
    });
    if (existingSubdomain) throw new ConflictException(`Subdomain '${subdomain}' already exists`);

    if (customDomain) {
      const [existingDomain, existingTenant] = await Promise.all([
        this.domainRepo.findOneBy({ domain: customDomain }),
        this.tenantRepo.findOneBy({ custom_domain: customDomain }),
      ]);
      if (existingDomain || existingTenant) throw new ConflictException(`Domain '${customDomain}' already in use`);
    }

    // Validate owner if provided
    if (data.owner_user_id) {
      const owner = await this.userRepo.findOneBy({ id: data.owner_user_id, organization_id: organizationId });
      if (!owner) throw new Error('Owner user not found');
    }

    const tenant = this.tenantRepo.create({
      organization_id: organizationId,
      name: data.name,
      subdomain,
      description: data.description,
      tier: data.tier || TenantTier.FREE,
      isolation_level: data.isolation_level || TenantIsolationLevel.SHARED,
      owner_user_id: data.owner_user_id,
      branding: data.branding,
      settings: data.settings,
      limits: data.limits,
      feature_flags: {},
      metadata: data.metadata,
      status: data.tier === TenantTier.FREE ? TenantStatus.TRIAL : TenantStatus.PROVISIONING,
      trial_ends_at: data.trial_days ? new Date(Date.now() + data.trial_days * 24 * 60 * 60 * 1000) : null,
    });

    const saved = await this.tenantRepo.save(tenant);

    // A supplied custom domain is registered as pending and cannot become the
    // tenant's active domain until its DNS ownership token is verified.
    if (customDomain) {
      await this.addCustomDomain(saved.id, customDomain, TenantDomainType.PRIMARY);
    }

    // Create default features based on tier
    await this.createDefaultFeatures(saved.id, saved.tier);

    // Provision tenant infrastructure
    await this.provisionTenant(saved);

    this.eventEmitter.emit('tenant.created', { tenant: saved });
    return saved;
  }

  async getTenants(organizationId: string, filters: TenantFilters = {}): Promise<{ items: Tenant[]; total: number }> {
    const { status, tier, isolation_level, search, page = 1, limit = 20 } = filters;
    const qb = this.tenantRepo.createQueryBuilder('tenant')
      .where('tenant.organization_id = :organizationId', { organizationId })
      .leftJoinAndSelect('tenant.owner', 'owner');

    if (status?.length) qb.andWhere('tenant.status IN (:...status)', { status });
    if (tier?.length) qb.andWhere('tenant.tier IN (:...tier)', { tier });
    if (isolation_level?.length) qb.andWhere('tenant.isolation_level = :isolation_level', { isolation_level });
    if (search) {
      qb.andWhere('(tenant.name ILIKE :search OR tenant.subdomain ILIKE :search OR tenant.custom_domain ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    qb.orderBy('tenant.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getTenantById(organizationId: string, tenantId: string): Promise<Tenant | null> {
    return this.tenantRepo.findOne({
      where: { id: tenantId, organization_id: organizationId },
      relations: ['owner', 'features', 'domains', 'usage_records'],
    });
  }

  async getTenantBySubdomain(subdomain: string): Promise<Tenant | null> {
    return this.tenantRepo.findOne({ where: { subdomain, status: TenantStatus.ACTIVE } });
  }

  async getTenantByCustomDomain(domain: string): Promise<Tenant | null> {
    const hostname = this.normalizeDomain(domain).replace(/^\*\./, '');
    let domainRecord = await this.domainRepo.findOneBy({
      domain: hostname,
      status: TenantDomainStatus.VERIFIED,
    });

    if (!domainRecord) {
      const labels = hostname.split('.');
      if (labels.length > 2) {
        domainRecord = await this.domainRepo.findOneBy({
          domain: `*.${labels.slice(1).join('.')}`,
          status: TenantDomainStatus.VERIFIED,
        });
      }
    }

    if (!domainRecord) return null;
    return this.tenantRepo.findOneBy({ id: domainRecord.tenant_id, status: TenantStatus.ACTIVE });
  }

  async updateTenant(
    organizationId: string,
    tenantId: string,
    data: Partial<Pick<Tenant,
      'name' | 'description' | 'tier' | 'branding' | 'settings' | 'limits' | 'feature_flags' |
      'billing_email' | 'billing_address' | 'payment_method' | 'metadata' | 'status' | 'custom_domain'
    >>,
  ): Promise<Tenant> {
    const tenant = await this.getTenantById(organizationId, tenantId);
    if (!tenant) throw new Error('Tenant not found');

    // Handle tier changes
    if (data.tier && data.tier !== tenant.tier) {
      await this.handleTierChange(tenant, data.tier);
    }

    // Handle custom domain changes
    if (data.custom_domain !== undefined && data.custom_domain !== tenant.custom_domain) {
      if (data.custom_domain) {
        const existing = await this.domainRepo.findOneBy({ domain: data.custom_domain });
        if (existing && existing.tenant_id !== tenantId) {
          throw new Error(`Domain '${data.custom_domain}' already in use`);
        }
      }
    }

    Object.assign(tenant, data);
    const saved = await this.tenantRepo.save(tenant);
    this.eventEmitter.emit('tenant.updated', { tenant: saved });
    return saved;
  }

  async deleteTenant(organizationId: string, tenantId: string): Promise<void> {
    const tenant = await this.getTenantById(organizationId, tenantId);
    if (!tenant) throw new Error('Tenant not found');

    tenant.status = TenantStatus.DEPROVISIONING;
    await this.tenantRepo.save(tenant);

    // Deprovision infrastructure
    await this.deprovisionTenant(tenant);

    tenant.status = TenantStatus.DELETED;
    tenant.deleted_at = new Date();
    await this.tenantRepo.save(tenant);

    this.eventEmitter.emit('tenant.deleted', { tenantId });
  }

  async suspendTenant(organizationId: string, tenantId: string, reason: string): Promise<Tenant> {
    const tenant = await this.getTenantById(organizationId, tenantId);
    if (!tenant) throw new Error('Tenant not found');

    tenant.status = TenantStatus.SUSPENDED;
    tenant.suspended_at = new Date();
    tenant.suspension_reason = reason;

    const saved = await this.tenantRepo.save(tenant);
    this.eventEmitter.emit('tenant.suspended', { tenant: saved, reason });
    return saved;
  }

  async reactivateTenant(organizationId: string, tenantId: string): Promise<Tenant> {
    const tenant = await this.getTenantById(organizationId, tenantId);
    if (!tenant) throw new Error('Tenant not found');

    if (tenant.status !== TenantStatus.SUSPENDED && tenant.status !== TenantStatus.EXPIRED) {
      throw new Error('Tenant is not suspended or expired');
    }

    tenant.status = TenantStatus.ACTIVE;
    tenant.suspended_at = null;
    tenant.suspension_reason = null;

    const saved = await this.tenantRepo.save(tenant);
    this.eventEmitter.emit('tenant.reactivated', { tenant: saved });
    return saved;
  }

  // ==================== Feature Management ====================

  private async createDefaultFeatures(tenantId: string, tier: TenantTier): Promise<void> {
    const defaultFeatures = this.getDefaultFeaturesForTier(tier);

    for (const feature of defaultFeatures) {
      const tenantFeature = this.featureRepo.create({
        tenant_id: tenantId,
        feature_key: feature.key,
        name: feature.name,
        description: feature.description,
        type: feature.type,
        status: feature.defaultEnabled ? TenantFeatureStatus.ENABLED : TenantFeatureStatus.DISABLED,
        config: feature.config,
        limits: feature.limits,
      });
      await this.featureRepo.save(tenantFeature);
    }
  }

  private getDefaultFeaturesForTier(tier: TenantTier): Array<{
    key: string;
    name: string;
    description: string;
    type: TenantFeatureType;
    defaultEnabled: boolean;
    config?: Record<string, any>;
    limits?: Record<string, any>;
  }> {
    const baseFeatures = [
      { key: 'core_platform', name: 'Core Platform', description: 'Core platform access', type: TenantFeatureType.MODULE, defaultEnabled: true },
      { key: 'user_management', name: 'User Management', description: 'User and team management', type: TenantFeatureType.MODULE, defaultEnabled: true },
      { key: 'basic_analytics', name: 'Basic Analytics', description: 'Basic reporting and dashboards', type: TenantFeatureType.MODULE, defaultEnabled: true },
      { key: 'api_access', name: 'API Access', description: 'REST API access', type: TenantFeatureType.API, defaultEnabled: true },
      { key: 'webhooks', name: 'Webhooks', description: 'Outbound webhook notifications', type: TenantFeatureType.INTEGRATION, defaultEnabled: true },
    ];

    const tierFeatures: Record<TenantTier, Array<typeof baseFeatures[0]>> = {
      [TenantTier.FREE]: [
        ...baseFeatures,
      ],
      [TenantTier.STARTER]: [
        ...baseFeatures,
        { key: 'advanced_analytics', name: 'Advanced Analytics', description: 'Advanced reporting and ML insights', type: TenantFeatureType.MODULE, defaultEnabled: true },
        { key: 'custom_branding', name: 'Custom Branding', description: 'Custom logos, colors, and CSS', type: TenantFeatureType.UI_COMPONENT, defaultEnabled: true },
        { key: 'email_templates', name: 'Email Templates', description: 'Custom email templates', type: TenantFeatureType.UI_COMPONENT, defaultEnabled: true },
      ],
      [TenantTier.PROFESSIONAL]: [
        ...baseFeatures,
        { key: 'advanced_analytics', name: 'Advanced Analytics', description: 'Advanced reporting and ML insights', type: TenantFeatureType.MODULE, defaultEnabled: true },
        { key: 'custom_branding', name: 'Custom Branding', description: 'Custom logos, colors, and CSS', type: TenantFeatureType.UI_COMPONENT, defaultEnabled: true },
        { key: 'email_templates', name: 'Email Templates', description: 'Custom email templates', type: TenantFeatureType.UI_COMPONENT, defaultEnabled: true },
        { key: 'sso', name: 'Single Sign-On', description: 'SAML/OIDC SSO integration', type: TenantFeatureType.INTEGRATION, defaultEnabled: true },
        { key: 'audit_logs', name: 'Audit Logs', description: 'Comprehensive audit trail', type: TenantFeatureType.MODULE, defaultEnabled: true },
        { key: 'data_export', name: 'Data Export', description: 'Bulk data export capabilities', type: TenantFeatureType.API, defaultEnabled: true },
        { key: 'custom_domains', name: 'Custom Domains', description: 'Custom domain support', type: TenantFeatureType.INTEGRATION, defaultEnabled: true },
      ],
      [TenantTier.ENTERPRISE]: [
        ...baseFeatures,
        { key: 'advanced_analytics', name: 'Advanced Analytics', description: 'Advanced reporting and ML insights', type: TenantFeatureType.MODULE, defaultEnabled: true },
        { key: 'custom_branding', name: 'Custom Branding', description: 'Custom logos, colors, and CSS', type: TenantFeatureType.UI_COMPONENT, defaultEnabled: true },
        { key: 'email_templates', name: 'Email Templates', description: 'Custom email templates', type: TenantFeatureType.UI_COMPONENT, defaultEnabled: true },
        { key: 'sso', name: 'Single Sign-On', description: 'SAML/OIDC SSO integration', type: TenantFeatureType.INTEGRATION, defaultEnabled: true },
        { key: 'audit_logs', name: 'Audit Logs', description: 'Comprehensive audit trail', type: TenantFeatureType.MODULE, defaultEnabled: true },
        { key: 'data_export', name: 'Data Export', description: 'Bulk data export capabilities', type: TenantFeatureType.API, defaultEnabled: true },
        { key: 'custom_domains', name: 'Custom Domains', description: 'Custom domain support', type: TenantFeatureType.INTEGRATION, defaultEnabled: true },
        { key: 'dedicated_infrastructure', name: 'Dedicated Infrastructure', description: 'Isolated database and compute', type: TenantFeatureType.MODULE, defaultEnabled: true },
        { key: 'advanced_security', name: 'Advanced Security', description: 'DLP, encryption, compliance', type: TenantFeatureType.MODULE, defaultEnabled: true },
        { key: 'priority_support', name: 'Priority Support', description: '24/7 priority support', type: TenantFeatureType.PERMISSION, defaultEnabled: true },
        { key: 'custom_integrations', name: 'Custom Integrations', description: 'Build custom integrations', type: TenantFeatureType.INTEGRATION, defaultEnabled: true },
        { key: 'sla_guarantee', name: 'SLA Guarantee', description: '99.99% uptime SLA', type: TenantFeatureType.PERMISSION, defaultEnabled: true },
      ],
      [TenantTier.CUSTOM]: baseFeatures, // Custom features configured manually
    };

    return tierFeatures[tier] || baseFeatures;
  }

  async getTenantFeatures(tenantId: string, filters: FeatureFilters = {}): Promise<{ items: TenantFeature[]; total: number }> {
    const { type, status, page = 1, limit = 50 } = filters;
    const qb = this.featureRepo.createQueryBuilder('feature')
      .where('feature.tenant_id = :tenantId', { tenantId });

    if (type?.length) qb.andWhere('feature.type IN (:...type)', { type });
    if (status?.length) qb.andWhere('feature.status IN (:...status)', { status });

    qb.orderBy('feature.feature_key', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async enableFeature(tenantId: string, featureKey: string, config?: Record<string, any>): Promise<TenantFeature> {
    const feature = await this.featureRepo.findOneBy({ tenant_id: tenantId, feature_key: featureKey });
    if (!feature) throw new Error('Feature not found');

    feature.status = TenantFeatureStatus.ENABLED;
    feature.enabled_at = new Date();
    if (config) feature.config = { ...feature.config, ...config };

    const saved = await this.featureRepo.save(feature);
    this.eventEmitter.emit('tenant.feature.enabled', { tenantId, feature: saved });
    return saved;
  }

  async disableFeature(tenantId: string, featureKey: string): Promise<TenantFeature> {
    const feature = await this.featureRepo.findOneBy({ tenant_id: tenantId, feature_key: featureKey });
    if (!feature) throw new Error('Feature not found');

    feature.status = TenantFeatureStatus.DISABLED;
    feature.enabled_at = null;

    const saved = await this.featureRepo.save(feature);
    this.eventEmitter.emit('tenant.feature.disabled', { tenantId, feature: saved });
    return saved;
  }

  async updateFeatureConfig(tenantId: string, featureKey: string, config: Record<string, any>): Promise<TenantFeature> {
    const feature = await this.featureRepo.findOneBy({ tenant_id: tenantId, feature_key: featureKey });
    if (!feature) throw new Error('Feature not found');

    feature.config = { ...feature.config, ...config };
    const saved = await this.featureRepo.save(feature);
    this.eventEmitter.emit('tenant.feature.config_updated', { tenantId, feature: saved });
    return saved;
  }

  async isFeatureEnabled(tenantId: string, featureKey: string): Promise<boolean> {
    const feature = await this.featureRepo.findOneBy({ tenant_id: tenantId, feature_key: featureKey });
    return feature?.status === TenantFeatureStatus.ENABLED;
  }

  // ==================== Domain Management ====================

  async addCustomDomain(tenantId: string, domain: string, type: TenantDomainType = TenantDomainType.ALIAS): Promise<TenantDomain> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const normalizedDomain = this.normalizeDomain(domain);

    const existing = await this.domainRepo.findOneBy({ domain: normalizedDomain });
    if (existing) throw new Error(`Domain '${normalizedDomain}' already in use`);
    const existingTenantMapping = await this.tenantRepo.findOneBy({ custom_domain: normalizedDomain });
    if (existingTenantMapping && existingTenantMapping.id !== tenantId) {
      throw new Error(`Domain '${normalizedDomain}' already in use`);
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');

    const tenantDomain = this.domainRepo.create({
      tenant_id: tenantId,
      domain: normalizedDomain,
      type,
      status: TenantDomainStatus.PENDING,
      is_primary: type === TenantDomainType.PRIMARY,
      dns_config: {
        provider: 'cloudflare',
        verification_token: verificationToken,
        records: this.generateDnsRecords(type, verificationToken),
      },
    });

    const saved = await this.domainRepo.save(tenantDomain);

    this.eventEmitter.emit('tenant.domain.added', { tenantDomain: saved });
    return saved;
  }

  private normalizeDomain(domain: string): string {
    if (typeof domain !== 'string') throw new Error('A valid domain name is required');

    const input = domain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split(/[/?#]/)[0]
      .replace(/:\d+$/, '')
      .replace(/\.$/, '');
    const wildcard = input.startsWith('*.');
    const hostname = domainToASCII(wildcard ? input.slice(2) : input);
    const labels = hostname.split('.');
    if (
      !hostname ||
      hostname.length > 253 ||
      labels.length < 2 ||
      labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    ) {
      throw new Error('A valid fully qualified domain name is required');
    }

    return wildcard ? `*.${hostname}` : hostname;
  }

  private generateDnsRecords(type: TenantDomainType, verificationToken: string): Array<any> {
    const records = [];
    const target = process.env.PLATFORM_CUSTOM_DOMAIN_TARGET?.trim().replace(/\.$/, '');

    if (target && (type === TenantDomainType.PRIMARY || type === TenantDomainType.ALIAS)) {
      records.push({ type: 'CNAME', name: '@', value: target, ttl: 300 });
    } else if (target && (type === TenantDomainType.SUBDOMAIN || type === TenantDomainType.WILDCARD)) {
      records.push({ type: 'CNAME', name: '*', value: target, ttl: 300 });
    }

    // The domain is only activated after this exact token is observed in DNS.
    records.push({ type: 'TXT', name: '_platform-verify', value: `platform-verify=${verificationToken}`, ttl: 300 });

    return records;
  }

  async verifyDomain(domainId: string, tenantId?: string): Promise<TenantDomain> {
    const domain = await this.domainRepo.findOneBy({
      id: domainId,
      ...(tenantId ? { tenant_id: tenantId } : {}),
    });
    if (!domain) throw new Error('Domain not found');
    if (domain.status === TenantDomainStatus.VERIFIED) return domain;

    const verificationToken = domain.dns_config?.verification_token;
    if (!verificationToken) {
      domain.status = TenantDomainStatus.FAILED;
      domain.error_message = 'The domain has no ownership verification token. Remove it and add it again.';
      domain.last_checked_at = new Date();
      return this.domainRepo.save(domain);
    }

    const hostname = domain.domain.replace(/^\*\./, '').replace(/\.$/, '');
    const recordName = `_platform-verify.${hostname}`;
    domain.status = TenantDomainStatus.VERIFYING;
    domain.last_checked_at = new Date();
    domain.error_message = null;

    try {
      const records = await resolveTxt(recordName);
      const expected = `platform-verify=${verificationToken}`;
      const ownsDomain = records.some((chunks) => chunks.join('') === expected);
      if (!ownsDomain) {
        domain.status = TenantDomainStatus.PENDING;
        domain.error_message = `TXT record ${recordName} does not contain the issued verification token.`;
        return this.domainRepo.save(domain);
      }

      domain.status = TenantDomainStatus.VERIFIED;
      domain.verified_at = new Date();
      domain.verification_method = 'dns';
      domain.verification_details = { record_name: recordName, checked_at: domain.last_checked_at };
      const saved = await this.domainRepo.save(domain);
      if (domain.is_primary) {
        await this.tenantRepo.update(domain.tenant_id, { custom_domain: domain.domain });
      }
      this.eventEmitter.emit('tenant.domain.verified', { domain: saved });
      return saved;
    } catch (error: any) {
      domain.status = TenantDomainStatus.PENDING;
      domain.error_message = `DNS TXT lookup failed (${error?.code || 'lookup_error'}). Add the verification record and try again.`;
      domain.verification_details = { record_name: recordName, checked_at: domain.last_checked_at };
      return this.domainRepo.save(domain);
    }
  }

  async getTenantDomains(tenantId: string, filters: DomainFilters = {}): Promise<{ items: TenantDomain[]; total: number }> {
    const { status, type, page = 1, limit = 20 } = filters;
    const qb = this.domainRepo.createQueryBuilder('domain')
      .where('domain.tenant_id = :tenantId', { tenantId });

    if (status?.length) qb.andWhere('domain.status IN (:...status)', { status });
    if (type?.length) qb.andWhere('domain.type IN (:...type)', { type });

    qb.orderBy('domain.is_primary', 'DESC').addOrderBy('domain.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async removeDomain(tenantId: string, domainId: string): Promise<void> {
    const domain = await this.domainRepo.findOneBy({ id: domainId, tenant_id: tenantId });
    if (!domain) throw new Error('Domain not found');

    if (domain.is_primary) {
      throw new Error('Cannot remove primary domain');
    }

    await this.domainRepo.remove(domain);
    this.eventEmitter.emit('tenant.domain.removed', { tenantId, domainId });
  }

  // ==================== Usage Tracking ====================

  async recordUsage(
    tenantId: string,
    metricType: TenantUsageMetricType,
    value: number,
    options?: {
      period_start?: Date;
      period_end?: Date;
      period_type?: string;
      breakdown?: Record<string, number>;
      limit_value?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<TenantUsage> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const periodStart = options?.period_start || new Date(new Date().setHours(0, 0, 0, 0));
    const periodEnd = options?.period_end || new Date(new Date().setHours(23, 59, 59, 999));
    const periodType = options?.period_type || 'day';

    // Find or create usage record
    let usage = await this.usageRepo.findOne({
      where: {
        tenant_id: tenantId,
        metric_type: metricType,
        period_start: periodStart,
        period_end: periodEnd,
      },
    });

    if (!usage) {
      // Get limit from tenant
      let limitValue = options?.limit_value || 0;
      if (!limitValue) {
        switch (metricType) {
          case TenantUsageMetricType.USERS:
            limitValue = tenant.limits?.max_users || 0;
            break;
          case TenantUsageMetricType.STORAGE:
            limitValue = (tenant.limits?.max_storage_gb || 0) * 1024 * 1024 * 1024;
            break;
          case TenantUsageMetricType.API_CALLS:
            limitValue = tenant.limits?.max_api_calls_per_month || 0;
            break;
          case TenantUsageMetricType.CUSTOM_DOMAINS:
            limitValue = tenant.limits?.max_custom_domains || 0;
            break;
        }
      }

      usage = this.usageRepo.create({
        tenant_id: tenantId,
        metric_type: metricType,
        value,
        peak_value: value,
        total_value: value,
        period_start: periodStart,
        period_end: periodEnd,
        period_type: periodType,
        limit_value: limitValue,
        utilization_percentage: limitValue > 0 ? (value / limitValue) * 100 : 0,
        breakdown: options?.breakdown,
        metadata: options?.metadata,
      });
    } else {
      usage.value = Math.max(usage.value, value);
      usage.peak_value = Math.max(usage.peak_value, value);
      usage.total_value += value;
      usage.utilization_percentage = usage.limit_value > 0 ? (usage.value / usage.limit_value) * 100 : 0;
      if (options?.breakdown) {
        usage.breakdown = { ...usage.breakdown, ...options.breakdown };
      }
      if (options?.metadata) {
        usage.metadata = { ...usage.metadata, ...options.metadata };
      }

      // Check limit exceeded
      if (usage.limit_value > 0 && usage.value > usage.limit_value && !usage.limit_exceeded) {
        usage.limit_exceeded = true;
        usage.limit_exceeded_at = new Date();
        usage.limit_exceeded_count++;
        this.eventEmitter.emit('tenant.usage.limit_exceeded', { tenantId, usage });
      }
    }

    const saved = await this.usageRepo.save(usage);

    // Update tenant current usage
    await this.updateTenantCurrentUsage(tenantId, metricType, value);

    return saved;
  }

  private async updateTenantCurrentUsage(tenantId: string, metricType: TenantUsageMetricType, value: number): Promise<void> {
    const updates: Partial<Tenant> = {};

    switch (metricType) {
      case TenantUsageMetricType.USERS:
        updates.current_users = value;
        break;
      case TenantUsageMetricType.STORAGE:
        updates.current_storage_bytes = value;
        break;
      case TenantUsageMetricType.API_CALLS:
        updates.current_api_calls_this_month = value;
        break;
    }

    if (Object.keys(updates).length > 0) {
      updates.last_activity_at = new Date();
      await this.tenantRepo.update(tenantId, updates);
    }
  }

  async getTenantUsage(tenantId: string, filters: UsageFilters = {}): Promise<{ items: TenantUsage[]; total: number }> {
    const { metric_type, period_start, period_end, page = 1, limit = 50 } = filters;
    const qb = this.usageRepo.createQueryBuilder('usage')
      .where('usage.tenant_id = :tenantId', { tenantId });

    if (metric_type?.length) qb.andWhere('usage.metric_type IN (:...metric_type)', { metric_type });
    if (period_start) qb.andWhere('usage.period_start >= :period_start', { period_start });
    if (period_end) qb.andWhere('usage.period_end <= :period_end', { period_end });

    qb.orderBy('usage.period_start', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  }

  async getUsageSummary(tenantId: string): Promise<Record<TenantUsageMetricType, { current: number; limit: number; percentage: number; exceeded: boolean }>> {
    const usage = await this.usageRepo.find({
      where: { tenant_id: tenantId },
      order: { period_start: 'DESC' },
    });

    const latestByMetric = new Map<TenantUsageMetricType, TenantUsage>();
    for (const u of usage) {
      if (!latestByMetric.has(u.metric_type)) {
        latestByMetric.set(u.metric_type, u);
      }
    }

    const summary: any = {};
    for (const [metric, u] of latestByMetric) {
      summary[metric] = {
        current: u.value,
        limit: u.limit_value,
        percentage: u.utilization_percentage,
        exceeded: u.limit_exceeded,
      };
    }

    return summary;
  }

  // ==================== Invitation Management ====================

  async inviteUser(
    tenantId: string,
    data: {
      email: string;
      name?: string;
      role: TenantInvitationRole;
      invited_by: string;
      expires_in_days?: number;
      custom_data?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<TenantInvitation> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    // Check for existing pending invitation
    const existing = await this.invitationRepo.findOne({
      where: { tenant_id: tenantId, email: data.email, status: TenantInvitationStatus.PENDING },
    });
    if (existing) throw new Error('Pending invitation already exists for this email');

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = data.expires_in_days
      ? new Date(Date.now() + data.expires_in_days * 24 * 60 * 60 * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // Default 7 days

    const invitation = this.invitationRepo.create({
      tenant_id: tenantId,
      organization_id: tenant.organization_id,
      email: data.email,
      name: data.name,
      role: data.role,
      token,
      invited_by: data.invited_by,
      expires_at: expiresAt,
      custom_data: data.custom_data,
      metadata: data.metadata,
    });

    const saved = await this.invitationRepo.save(invitation);

    // Send invitation email (would integrate with notifications)
    this.eventEmitter.emit('tenant.invitation.sent', { invitation: saved });

    return saved;
  }

  async acceptInvitation(token: string, userId: string, userEmail?: string): Promise<TenantInvitation> {
    const invitation = await this.invitationRepo.findOneBy({ token });
    if (!invitation) throw new Error('Invalid invitation token');

    if (invitation.status !== TenantInvitationStatus.PENDING) {
      throw new Error('Invitation is no longer valid');
    }

    if (!userEmail || invitation.email.trim().toLowerCase() !== userEmail.trim().toLowerCase()) {
      throw new Error('This invitation was sent to a different email address');
    }

    if (invitation.expires_at && invitation.expires_at < new Date()) {
      invitation.status = TenantInvitationStatus.EXPIRED;
      await this.invitationRepo.save(invitation);
      throw new Error('Invitation has expired');
    }

    // Add user to tenant (would integrate with IAM)
    invitation.status = TenantInvitationStatus.ACCEPTED;
    invitation.accepted_by = userId;
    invitation.accepted_at = new Date();

    const saved = await this.invitationRepo.save(invitation);
    this.eventEmitter.emit('tenant.invitation.accepted', { invitation: saved });
    return saved;
  }

  async declineInvitation(token: string, userEmail?: string): Promise<TenantInvitation> {
    const invitation = await this.invitationRepo.findOneBy({ token });
    if (!invitation) throw new Error('Invalid invitation token');

    if (!userEmail || invitation.email.trim().toLowerCase() !== userEmail.trim().toLowerCase()) {
      throw new Error('This invitation was sent to a different email address');
    }
    if (invitation.status !== TenantInvitationStatus.PENDING) {
      throw new Error('Invitation is no longer valid');
    }
    if (invitation.expires_at && invitation.expires_at < new Date()) {
      invitation.status = TenantInvitationStatus.EXPIRED;
      await this.invitationRepo.save(invitation);
      throw new Error('Invitation has expired');
    }

    invitation.status = TenantInvitationStatus.DECLINED;
    const saved = await this.invitationRepo.save(invitation);
    this.eventEmitter.emit('tenant.invitation.declined', { invitation: saved });
    return saved;
  }

  async revokeInvitation(tenantId: string, invitationId: string, revokedBy: string, reason?: string): Promise<TenantInvitation> {
    const invitation = await this.invitationRepo.findOneBy({ id: invitationId, tenant_id: tenantId });
    if (!invitation) throw new Error('Invitation not found');

    invitation.status = TenantInvitationStatus.REVOKED;
    invitation.revoked_at = new Date();
    invitation.revoked_by = revokedBy;
    invitation.revocation_reason = reason;

    const saved = await this.invitationRepo.save(invitation);
    this.eventEmitter.emit('tenant.invitation.revoked', { invitation: saved });
    return saved;
  }

  async getTenantInvitations(tenantId: string, status?: TenantInvitationStatus[]): Promise<TenantInvitation[]> {
    const qb = this.invitationRepo.createQueryBuilder('invitation')
      .where('invitation.tenant_id = :tenantId', { tenantId });

    if (status?.length) {
      qb.andWhere('invitation.status IN (:...status)', { status });
    }

    qb.orderBy('invitation.created_at', 'DESC');
    return qb.getMany();
  }

  // ==================== Provisioning ====================

  private async provisionTenant(tenant: Tenant): Promise<void> {
    this.logger.log(`Provisioning tenant ${tenant.id} (${tenant.subdomain})`);

    // Simulate provisioning based on isolation level
    switch (tenant.isolation_level) {
      case TenantIsolationLevel.SHARED:
        // Shared database - just create schema/namespace
        await this.provisionShared(tenant);
        break;
      case TenantIsolationLevel.SCHEMA:
        // Separate schema
        await this.provisionSchema(tenant);
        break;
      case TenantIsolationLevel.DATABASE:
        // Separate database
        await this.provisionDatabase(tenant);
        break;
      case TenantIsolationLevel.CLUSTER:
        // Separate cluster
        await this.provisionCluster(tenant);
        break;
    }

    // Update status to active
    tenant.status = TenantStatus.ACTIVE;
    await this.tenantRepo.save(tenant);
  }

  private async provisionShared(tenant: Tenant): Promise<void> {
    // Create tenant-specific tables/views in shared schema
    this.logger.log(`Provisioned shared tenant ${tenant.id}`);
  }

  private async provisionSchema(tenant: Tenant): Promise<void> {
    // Create separate PostgreSQL schema
    this.logger.log(`Provisioned schema tenant ${tenant.id}`);
  }

  private async provisionDatabase(tenant: Tenant): Promise<void> {
    // Provision separate database instance
    this.logger.log(`Provisioned database tenant ${tenant.id}`);
  }

  private async provisionCluster(tenant: Tenant): Promise<void> {
    // Provision separate Kubernetes cluster
    this.logger.log(`Provisioned cluster tenant ${tenant.id}`);
  }

  private async deprovisionTenant(tenant: Tenant): Promise<void> {
    this.logger.log(`Deprovisioning tenant ${tenant.id}`);

    // Clean up based on isolation level
    // In production, this would drop schemas, databases, clusters, etc.
  }

  private async handleTierChange(tenant: Tenant, newTier: TenantTier): Promise<void> {
    // Update limits based on new tier
    const newLimits = this.getLimitsForTier(newTier);
    tenant.limits = { ...tenant.limits, ...newLimits };

    // Update features
    const newFeatures = this.getDefaultFeaturesForTier(newTier);
    for (const feature of newFeatures) {
      let existing = await this.featureRepo.findOneBy({ tenant_id: tenant.id, feature_key: feature.key });
      if (!existing) {
        existing = this.featureRepo.create({
          tenant_id: tenant.id,
          feature_key: feature.key,
          name: feature.name,
          description: feature.description,
          type: feature.type,
          status: feature.defaultEnabled ? TenantFeatureStatus.ENABLED : TenantFeatureStatus.DISABLED,
          config: feature.config,
          limits: feature.limits,
        });
      } else {
        existing.status = feature.defaultEnabled ? TenantFeatureStatus.ENABLED : TenantFeatureStatus.DISABLED;
      }
      await this.featureRepo.save(existing);
    }
  }

  private getLimitsForTier(tier: TenantTier): Tenant['limits'] {
    const limits: Record<TenantTier, Tenant['limits']> = {
      [TenantTier.FREE]: { max_users: 5, max_storage_gb: 1, max_api_calls_per_month: 10000, max_webhooks: 5, max_integrations: 3, max_custom_domains: 0, max_teams: 1, max_projects: 3, max_file_size_mb: 10, max_concurrent_jobs: 2 },
      [TenantTier.STARTER]: { max_users: 25, max_storage_gb: 10, max_api_calls_per_month: 100000, max_webhooks: 20, max_integrations: 10, max_custom_domains: 1, max_teams: 5, max_projects: 20, max_file_size_mb: 100, max_concurrent_jobs: 10 },
      [TenantTier.PROFESSIONAL]: { max_users: 100, max_storage_gb: 100, max_api_calls_per_month: 1000000, max_webhooks: 100, max_integrations: 50, max_custom_domains: 5, max_teams: 20, max_projects: 100, max_file_size_mb: 500, max_concurrent_jobs: 50 },
      [TenantTier.ENTERPRISE]: { max_users: 1000, max_storage_gb: 1000, max_api_calls_per_month: 10000000, max_webhooks: 500, max_integrations: 200, max_custom_domains: 20, max_teams: 100, max_projects: 500, max_file_size_mb: 2000, max_concurrent_jobs: 200 },
      [TenantTier.CUSTOM]: { max_users: 0, max_storage_gb: 0, max_api_calls_per_month: 0, max_webhooks: 0, max_integrations: 0, max_custom_domains: 0, max_teams: 0, max_projects: 0, max_file_size_mb: 0, max_concurrent_jobs: 0 },
    };

    return limits[tier] || limits[TenantTier.FREE];
  }

  // ==================== Dashboard ====================

  async getMultiTenancyDashboard(organizationId: string): Promise<{
    total_tenants: number;
    active_tenants: number;
    suspended_tenants: number;
    trial_tenants: number;
    by_tier: Record<TenantTier, number>;
    total_users: number;
    total_storage_gb: number;
    total_api_calls_month: number;
    avg_utilization: number;
    expiring_trials: Tenant[];
    limit_exceeded_tenants: Tenant[];
  }> {
    const tenants = await this.tenantRepo.find({
      where: { organization_id: organizationId },
    });

    const byTier: Record<TenantTier, number> = {} as any;
    let totalUsers = 0;
    let totalStorage = 0;
    let totalApiCalls = 0;
    let totalUtilization = 0;
    let utilizationCount = 0;

    const expiringTrials: Tenant[] = [];
    const limitExceeded: Tenant[] = [];

    for (const tenant of tenants) {
      byTier[tenant.tier] = (byTier[tenant.tier] || 0) + 1;
      totalUsers += tenant.current_users;
      totalStorage += tenant.current_storage_bytes / (1024 * 1024 * 1024);
      totalApiCalls += tenant.current_api_calls_this_month;

      // Check trial expiration
      if (tenant.trial_ends_at && tenant.trial_ends_at > new Date() && tenant.trial_ends_at < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)) {
        expiringTrials.push(tenant);
      }

      // Check limit exceeded
      if (tenant.limits?.max_users && tenant.current_users > tenant.limits.max_users) {
        limitExceeded.push(tenant);
      }

      const usage = await this.getUsageSummary(tenant.id);
      for (const metric of Object.values(usage)) {
        totalUtilization += metric.percentage;
        utilizationCount++;
      }
    }

    return {
      total_tenants: tenants.length,
      active_tenants: tenants.filter(t => t.status === TenantStatus.ACTIVE).length,
      suspended_tenants: tenants.filter(t => t.status === TenantStatus.SUSPENDED).length,
      trial_tenants: tenants.filter(t => t.status === TenantStatus.TRIAL).length,
      by_tier: byTier,
      total_users: totalUsers,
      total_storage_gb: Math.round(totalStorage * 100) / 100,
      total_api_calls_month: totalApiCalls,
      avg_utilization: utilizationCount > 0 ? totalUtilization / utilizationCount : 0,
      expiring_trials: expiringTrials,
      limit_exceeded_tenants: limitExceeded,
    };
  }
}
