import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { FeatureEntitlement, FeatureCategory, FeatureAccessLevel, MeteringType } from '../entities/feature-entitlement.entity';
import { Subscription } from '../../subscription/entities/subscription.entity';
import { FeatureRegistryService } from './feature-registry.service';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface EntitlementCheckResult {
  allowed: boolean;
  reason?: string;
  currentUsage?: number;
  limit?: number;
  resetAt?: Date;
  feature?: FeatureEntitlement;
}

export interface UsageRecord {
  featureKey: string;
  organizationId: string;
  quantity: number;
  metadata?: Record<string, any>;
  timestamp?: Date;
}

export interface FeatureEntitlementSummary {
  featureKey: string;
  featureName: string;
  category: FeatureCategory;
  accessLevel: FeatureAccessLevel;
  isEnabled: boolean;
  isTrial: boolean;
  trialEndsAt?: Date;
  meteringType: MeteringType;
  meteringRate: number;
  meteringLimit: number;
  currentUsage: number;
  usagePercent: number;
  expiresAt?: Date;
  isOverLimit: boolean;
  isNearLimit: boolean;
}

@Injectable()
export class EnhancedEntitlementsService {
  constructor(
    @InjectRepository(FeatureEntitlement)
    private readonly featureEntitlementRepo: Repository<FeatureEntitlement>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Organization)
    private readonly organizationRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly featureRegistry: FeatureRegistryService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Initialize feature entitlements for an organization based on their subscription plan
   */
  async initializeOrganizationEntitlements(
    organizationId: string,
    grantedBy: string,
  ): Promise<FeatureEntitlement[]> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { organization_id: organizationId },
    });

    const plan = subscription?.plan || 'free';
    const isActive = subscription && this.isSubscriptionActive(subscription);

    const createdEntitlements: FeatureEntitlement[] = [];

    for (const feature of this.featureRegistry.getAllFeatures()) {
      const existing = await this.featureEntitlementRepo.findOne({
        where: { organization_id: organizationId, feature_key: feature.key },
      });

      if (existing) continue;

      const accessLevel = this.determineAccessLevel(feature, plan, isActive);
      const isEnabled = accessLevel !== FeatureAccessLevel.NONE;
      const isTrial = this.isTrialFeature(feature, plan);
      const trialEndsAt = isTrial ? this.calculateTrialEndDate() : null;

      const entitlement = this.featureEntitlementRepo.create({
        organization_id: organizationId,
        feature_key: feature.key,
        feature_name: feature.name,
        category: feature.category,
        access_level: accessLevel,
        is_enabled: isEnabled,
        is_trial: isTrial,
        trial_ends_at: trialEndsAt,
        metering_type: feature.metering_type,
        metering_rate: feature.default_metering_rate,
        metering_limit: feature.default_metering_limit,
        current_usage: 0,
        usage_reset_at: this.calculateNextResetDate(feature.metering_type),
        granted_by: grantedBy,
        subscription_id: subscription?.id,
        metadata: {
          plan_at_creation: plan,
          auto_provisioned: true,
        },
      });

      await this.featureEntitlementRepo.save(entitlement);
      createdEntitlements.push(entitlement);

      // Emit event for audit/logging
      this.eventEmitter.emit('entitlement.created', {
        organizationId,
        featureKey: feature.key,
        accessLevel,
        grantedBy,
      });
    }

    return createdEntitlements;
  }

  /**
   * Check if organization has access to a feature
   */
  async checkFeatureAccess(
    organizationId: string,
    featureKey: string,
    additionalQuantity = 1,
  ): Promise<EntitlementCheckResult> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: organizationId, feature_key: featureKey },
    });

    if (!entitlement) {
      // Auto-provision if feature exists in registry
      const featureDef = this.featureRegistry.getFeature(featureKey);
      if (featureDef) {
        await this.initializeOrganizationEntitlements(organizationId, 'system');
        return this.checkFeatureAccess(organizationId, featureKey, additionalQuantity);
      }
      return { allowed: false, reason: `Feature ${featureKey} not found` };
    }

    // Check if enabled
    if (!entitlement.is_enabled) {
      return {
        allowed: false,
        reason: `Feature ${featureKey} is disabled`,
        feature: entitlement,
      };
    }

    // Check trial expiry
    if (entitlement.is_trial && entitlement.trial_ends_at && new Date() > entitlement.trial_ends_at) {
      return {
        allowed: false,
        reason: `Trial for ${featureKey} has expired`,
        feature: entitlement,
      };
    }

    // Check expiration
    if (entitlement.expires_at && new Date() > entitlement.expires_at) {
      return {
        allowed: false,
        reason: `Entitlement for ${featureKey} has expired`,
        feature: entitlement,
      };
    }

    // Check access level
    if (entitlement.access_level === FeatureAccessLevel.NONE) {
      return {
        allowed: false,
        reason: `No access to ${featureKey}`,
        feature: entitlement,
      };
    }

    // Check metering limits
    if (entitlement.metering_type !== MeteringType.NONE && entitlement.metering_limit > 0) {
      const projectedUsage = entitlement.current_usage + additionalQuantity;
      if (projectedUsage > entitlement.metering_limit) {
        return {
          allowed: false,
          reason: `Usage limit exceeded for ${featureKey}. Limit: ${entitlement.metering_limit}, Current: ${entitlement.current_usage}`,
          currentUsage: entitlement.current_usage,
          limit: entitlement.metering_limit,
          resetAt: entitlement.usage_reset_at,
          feature: entitlement,
        };
      }
    }

    return {
      allowed: true,
      currentUsage: entitlement.current_usage,
      limit: entitlement.metering_limit,
      resetAt: entitlement.usage_reset_at,
      feature: entitlement,
    };
  }

  /**
   * Assert that organization can use a feature (throws if not allowed)
   */
  async assertFeatureAccess(
    organizationId: string,
    featureKey: string,
    additionalQuantity = 1,
  ): Promise<void> {
    const result = await this.checkFeatureAccess(organizationId, featureKey, additionalQuantity);
    if (!result.allowed) {
      throw new ForbiddenException(result.reason);
    }
  }

  /**
   * Record usage for a metered feature
   */
  async recordUsage(record: UsageRecord): Promise<FeatureEntitlement> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: record.organizationId, feature_key: record.featureKey },
    });

    if (!entitlement) {
      throw new NotFoundException(`Entitlement not found for feature ${record.featureKey}`);
    }

    if (entitlement.metering_type === MeteringType.NONE) {
      return entitlement; // No metering needed
    }

    // Check if we need to reset usage (new billing period)
    if (entitlement.usage_reset_at && new Date() >= entitlement.usage_reset_at) {
      entitlement.current_usage = 0;
      entitlement.usage_reset_at = this.calculateNextResetDate(entitlement.metering_type);
    }

    const previousUsage = entitlement.current_usage;
    entitlement.current_usage += record.quantity;

    await this.featureEntitlementRepo.save(entitlement);

    // Emit usage event
    this.eventEmitter.emit('entitlement.usage_recorded', {
      organizationId: record.organizationId,
      featureKey: record.featureKey,
      quantity: record.quantity,
      previousUsage,
      newUsage: entitlement.current_usage,
      limit: entitlement.metering_limit,
      metadata: record.metadata,
    });

    // Check if near limit (80%)
    if (
      entitlement.metering_limit > 0 &&
      entitlement.current_usage / entitlement.metering_limit >= 0.8
    ) {
      this.eventEmitter.emit('entitlement.near_limit', {
        organizationId: record.organizationId,
        featureKey: record.featureKey,
        usagePercent: entitlement.current_usage / entitlement.metering_limit,
      });
    }

    // Check if over limit
    if (entitlement.metering_limit > 0 && entitlement.current_usage > entitlement.metering_limit) {
      this.eventEmitter.emit('entitlement.over_limit', {
        organizationId: record.organizationId,
        featureKey: record.featureKey,
        usage: entitlement.current_usage,
        limit: entitlement.metering_limit,
      });
    }

    return entitlement;
  }

  /**
   * Get all feature entitlements for an organization with summary
   */
  async getOrganizationEntitlements(organizationId: string): Promise<FeatureEntitlementSummary[]> {
    const entitlements = await this.featureEntitlementRepo.find({
      where: { organization_id: organizationId },
      order: { category: 'ASC', feature_name: 'ASC' },
    });

    return entitlements.map(e => this.toSummary(e));
  }

  /**
   * Get entitlements by category
   */
  async getEntitlementsByCategory(
    organizationId: string,
    category: FeatureCategory,
  ): Promise<FeatureEntitlementSummary[]> {
    const entitlements = await this.featureEntitlementRepo.find({
      where: { organization_id: organizationId, category },
      order: { feature_name: 'ASC' },
    });

    return entitlements.map(e => this.toSummary(e));
  }

  /**
   * Update feature entitlement (admin only)
   */
  async updateEntitlement(
    organizationId: string,
    featureKey: string,
    updates: Partial<FeatureEntitlement>,
    updatedBy: string,
  ): Promise<FeatureEntitlement> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: organizationId, feature_key: featureKey },
    });

    if (!entitlement) {
      throw new NotFoundException(`Entitlement not found for feature ${featureKey}`);
    }

    const previousState = { ...entitlement };

    // Validate access level change
    if (updates.access_level && updates.access_level !== entitlement.access_level) {
      const featureDef = this.featureRegistry.getFeature(featureKey);
      if (featureDef && updates.access_level === FeatureAccessLevel.ADMIN) {
        // Admin access requires special handling
      }
    }

    Object.assign(entitlement, updates);
    entitlement.metadata = {
      ...entitlement.metadata,
      last_updated_by: updatedBy,
      last_updated_at: new Date().toISOString(),
      previous_state: {
        access_level: previousState.access_level,
        is_enabled: previousState.is_enabled,
        metering_limit: previousState.metering_limit,
      },
    };

    await this.featureEntitlementRepo.save(entitlement);

    this.eventEmitter.emit('entitlement.updated', {
      organizationId,
      featureKey,
      updatedBy,
      changes: updates,
      previousState,
    });

    return entitlement;
  }

  /**
   * Bulk update entitlements (e.g., on plan change)
   */
  async bulkUpdateEntitlements(
    organizationId: string,
    updates: Array<{ featureKey: string; updates: Partial<FeatureEntitlement> }>,
    updatedBy: string,
  ): Promise<FeatureEntitlement[]> {
    const results: FeatureEntitlement[] = [];

    for (const { featureKey, updates: featureUpdates } of updates) {
      try {
        const result = await this.updateEntitlement(organizationId, featureKey, featureUpdates, updatedBy);
        results.push(result);
      } catch (error) {
        // Log but continue with other updates
        console.error(`Failed to update entitlement ${featureKey}:`, error);
      }
    }

    return results;
  }

  /**
   * Enable a feature for an organization
   */
  async enableFeature(
    organizationId: string,
    featureKey: string,
    enabledBy: string,
    options?: { trialDays?: number; expiresAt?: Date; customLimits?: Record<string, any> },
  ): Promise<FeatureEntitlement> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: organizationId, feature_key: featureKey },
    });

    if (!entitlement) {
      throw new NotFoundException(`Entitlement not found for feature ${featureKey}`);
    }

    const featureDef = this.featureRegistry.getFeature(featureKey);
    if (!featureDef) {
      throw new NotFoundException(`Feature definition not found for ${featureKey}`);
    }

    // Check dependencies
    const orgEntitlements = await this.getOrganizationEntitlements(organizationId);
    const enabledFeatures = new Set(
      orgEntitlements.filter(e => e.isEnabled && e.accessLevel !== FeatureAccessLevel.NONE).map(e => e.featureKey)
    );

    const depCheck = this.featureRegistry.validateDependencies(featureKey, enabledFeatures);
    if (!depCheck.valid) {
      throw new BadRequestException(
        `Missing required dependencies: ${depCheck.missing.join(', ')}`,
      );
    }

    const conflictCheck = this.featureRegistry.validateConflicts(featureKey, enabledFeatures);
    if (!conflictCheck.valid) {
      throw new BadRequestException(
        `Conflicts with enabled features: ${conflictCheck.conflicts.join(', ')}`,
      );
    }

    const updates: Partial<FeatureEntitlement> = {
      is_enabled: true,
      access_level: FeatureAccessLevel.WRITE,
      is_trial: !!options?.trialDays,
      trial_ends_at: options?.trialDays
        ? new Date(Date.now() + options.trialDays * 24 * 60 * 60 * 1000)
        : options?.expiresAt,
      expires_at: options?.expiresAt,
      custom_limits: options?.customLimits,
      metadata: {
        ...entitlement.metadata,
        enabled_by: enabledBy,
        enabled_at: new Date().toISOString(),
      },
    };

    return this.updateEntitlement(organizationId, featureKey, updates, enabledBy);
  }

  /**
   * Disable a feature for an organization
   */
  async disableFeature(
    organizationId: string,
    featureKey: string,
    disabledBy: string,
  ): Promise<FeatureEntitlement> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: organizationId, feature_key: featureKey },
    });

    if (!entitlement) {
      throw new NotFoundException(`Entitlement not found for feature ${featureKey}`);
    }

    return this.updateEntitlement(organizationId, featureKey, {
      is_enabled: false,
      access_level: FeatureAccessLevel.NONE,
      is_trial: false,
      trial_ends_at: null,
      metadata: {
        ...entitlement.metadata,
        disabled_by: disabledBy,
        disabled_at: new Date().toISOString(),
      },
    }, disabledBy);
  }

  /**
   * Grant trial access to a feature
   */
  async grantTrial(
    organizationId: string,
    featureKey: string,
    trialDays: number,
    grantedBy: string,
  ): Promise<FeatureEntitlement> {
    return this.enableFeature(organizationId, featureKey, grantedBy, { trialDays });
  }

  /**
   * Extend trial period
   */
  async extendTrial(
    organizationId: string,
    featureKey: string,
    additionalDays: number,
    extendedBy: string,
  ): Promise<FeatureEntitlement> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: organizationId, feature_key: featureKey },
    });

    if (!entitlement || !entitlement.is_trial || !entitlement.trial_ends_at) {
      throw new BadRequestException('Feature is not on trial or trial not found');
    }

    const newEndDate = new Date(entitlement.trial_ends_at.getTime() + additionalDays * 24 * 60 * 60 * 1000);

    return this.updateEntitlement(organizationId, featureKey, {
      trial_ends_at: newEndDate,
      metadata: {
        ...entitlement.metadata,
        trial_extended_by: extendedBy,
        trial_extended_at: new Date().toISOString(),
        previous_trial_end: entitlement.trial_ends_at,
      },
    }, extendedBy);
  }

  /**
   * Convert trial to paid
   */
  async convertTrialToPaid(
    organizationId: string,
    featureKey: string,
    convertedBy: string,
  ): Promise<FeatureEntitlement> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: organizationId, feature_key: featureKey },
    });

    if (!entitlement || !entitlement.is_trial) {
      throw new BadRequestException('Feature is not on trial');
    }

    return this.updateEntitlement(organizationId, featureKey, {
      is_trial: false,
      trial_ends_at: null,
      access_level: FeatureAccessLevel.WRITE,
      metadata: {
        ...entitlement.metadata,
        trial_converted_by: convertedBy,
        trial_converted_at: new Date().toISOString(),
      },
    }, convertedBy);
  }

  /**
   * Get usage analytics for an organization
   */
  async getUsageAnalytics(organizationId: string): Promise<{
    totalFeatures: number;
    enabledFeatures: number;
    meteredFeatures: number;
    overLimitFeatures: number;
    nearLimitFeatures: number;
    trialFeatures: number;
    expiringTrials: number;
    usageByCategory: Record<FeatureCategory, { used: number; limit: number; features: number }>;
    topFeaturesByUsage: FeatureEntitlementSummary[];
  }> {
    const entitlements = await this.getOrganizationEntitlements(organizationId);

    const meteredFeatures = entitlements.filter(e => e.meteringType !== MeteringType.NONE);
    const overLimitFeatures = entitlements.filter(e => e.isOverLimit);
    const nearLimitFeatures = entitlements.filter(e => e.isNearLimit && !e.isOverLimit);
    const trialFeatures = entitlements.filter(e => e.isTrial);
    const expiringTrials = trialFeatures.filter(
      e => e.trialEndsAt && e.trialEndsAt < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    );

    const usageByCategory: Record<FeatureCategory, { used: number; limit: number; features: number }> = {} as any;
    for (const category of Object.values(FeatureCategory)) {
      const catFeatures = entitlements.filter(e => e.category === category);
      usageByCategory[category] = {
        used: catFeatures.reduce((sum, f) => sum + f.currentUsage, 0),
        limit: catFeatures.reduce((sum, f) => sum + (f.meteringLimit > 0 ? f.meteringLimit : 0), 0),
        features: catFeatures.length,
      };
    }

    const topFeaturesByUsage = entitlements
      .filter(e => e.meteringType !== MeteringType.NONE && e.meteringLimit > 0)
      .sort((a, b) => b.usagePercent - a.usagePercent)
      .slice(0, 10);

    return {
      totalFeatures: entitlements.length,
      enabledFeatures: entitlements.filter(e => e.isEnabled).length,
      meteredFeatures: meteredFeatures.length,
      overLimitFeatures: overLimitFeatures.length,
      nearLimitFeatures: nearLimitFeatures.length,
      trialFeatures: trialFeatures.length,
      expiringTrials: expiringTrials.length,
      usageByCategory,
      topFeaturesByUsage,
    };
  }

  /**
   * Reset usage for a feature (admin or scheduled)
   */
  async resetUsage(
    organizationId: string,
    featureKey: string,
    resetBy: string,
  ): Promise<FeatureEntitlement> {
    const entitlement = await this.featureEntitlementRepo.findOne({
      where: { organization_id: organizationId, feature_key: featureKey },
    });

    if (!entitlement) {
      throw new NotFoundException(`Entitlement not found for feature ${featureKey}`);
    }

    const previousUsage = entitlement.current_usage;
    entitlement.current_usage = 0;
    entitlement.usage_reset_at = this.calculateNextResetDate(entitlement.metering_type);
    entitlement.metadata = {
      ...entitlement.metadata,
      last_reset_by: resetBy,
      last_reset_at: new Date().toISOString(),
      previous_usage: previousUsage,
    };

    await this.featureEntitlementRepo.save(entitlement);

    this.eventEmitter.emit('entitlement.usage_reset', {
      organizationId,
      featureKey,
      resetBy,
      previousUsage,
    });

    return entitlement;
  }

  /**
   * Get all organizations using a specific feature
   */
  async getOrganizationsUsingFeature(featureKey: string): Promise<FeatureEntitlement[]> {
    return this.featureEntitlementRepo.find({
      where: { feature_key: featureKey, is_enabled: true },
      relations: ['subscription'],
    });
  }

  /**
   * Sync entitlements with subscription plan changes
   */
  async syncWithSubscription(organizationId: string, syncedBy: string): Promise<FeatureEntitlement[]> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { organization_id: organizationId },
    });

    const plan = subscription?.plan || 'free';
    const isActive = subscription && this.isSubscriptionActive(subscription);

    const entitlements = await this.featureEntitlementRepo.find({
      where: { organization_id: organizationId },
    });

    const updated: FeatureEntitlement[] = [];

    for (const entitlement of entitlements) {
      const featureDef = this.featureRegistry.getFeature(entitlement.feature_key);
      if (!featureDef) continue;

      const newAccessLevel = this.determineAccessLevel(featureDef, plan, isActive);
      const shouldBeEnabled = newAccessLevel !== FeatureAccessLevel.NONE;

      if (
        entitlement.access_level !== newAccessLevel ||
        entitlement.is_enabled !== shouldBeEnabled
      ) {
        const updatedEntitlement = await this.updateEntitlement(organizationId, entitlement.feature_key, {
          access_level: newAccessLevel,
          is_enabled: shouldBeEnabled,
          metering_limit: featureDef.default_metering_limit,
          metering_rate: featureDef.default_metering_rate,
          metadata: {
            ...entitlement.metadata,
            synced_from_plan: plan,
            synced_at: new Date().toISOString(),
            synced_by: syncedBy,
          },
        }, syncedBy);
        updated.push(updatedEntitlement);
      }
    }

    return updated;
  }

  // Private helper methods
  private isSubscriptionActive(subscription: Subscription): boolean {
    const status = String(subscription.status || '').toLowerCase();
    if (!['active', 'trial'].includes(status)) return false;
    if (subscription.end_date) {
      const end = new Date(`${subscription.end_date}T23:59:59.999Z`).getTime();
      if (Number.isFinite(end) && end < Date.now()) return false;
    }
    return true;
  }

  private determineAccessLevel(
    feature: ReturnType<typeof this.featureRegistry.getFeature>,
    plan: string,
    isActive: boolean,
  ): FeatureAccessLevel {
    if (!isActive || plan === 'free') {
      // Free plan gets basic access to core features only
      return feature.category === FeatureCategory.CORE
        ? feature.default_access_level
        : FeatureAccessLevel.NONE;
    }

    // Paid plans get default access level
    switch (plan) {
      case 'starter':
        return feature.category === FeatureCategory.CORE || feature.category === FeatureCategory.ANALYTICS
          ? feature.default_access_level
          : FeatureAccessLevel.NONE;
      case 'professional':
        return ['core', 'analytics', 'integrations', 'collaboration'].includes(feature.category)
          ? feature.default_access_level
          : FeatureAccessLevel.NONE;
      case 'enterprise':
      default:
        return feature.default_access_level;
    }
  }

  private isTrialFeature(feature: ReturnType<typeof this.featureRegistry.getFeature>, plan: string): boolean {
    // Beta features are trial by default for non-enterprise plans
    return feature.is_beta && plan !== 'enterprise';
  }

  private calculateTrialEndDate(days = 30): Date {
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  }

  private calculateNextResetDate(meteringType: MeteringType): Date {
    const now = new Date();
    switch (meteringType) {
      case MeteringType.PER_SEAT:
      case MeteringType.PER_GB_STORAGE:
        // Monthly reset
        return new Date(now.getFullYear(), now.getMonth() + 1, 1);
      case MeteringType.PER_REQUEST:
      case MeteringType.PER_TRANSACTION:
      case MeteringType.PER_API_CALL:
      case MeteringType.PER_DOCUMENT:
      case MeteringType.PER_AI_INFERENCE:
        // Daily reset
        return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      default:
        // Monthly default
        return new Date(now.getFullYear(), now.getMonth() + 1, 1);
    }
  }

  private toSummary(entitlement: FeatureEntitlement): FeatureEntitlementSummary {
    const usagePercent = entitlement.metering_limit > 0
      ? (entitlement.current_usage / entitlement.metering_limit) * 100
      : 0;

    return {
      featureKey: entitlement.feature_key,
      featureName: entitlement.feature_name,
      category: entitlement.category,
      accessLevel: entitlement.access_level,
      isEnabled: entitlement.is_enabled,
      isTrial: entitlement.is_trial,
      trialEndsAt: entitlement.trial_ends_at,
      meteringType: entitlement.metering_type,
      meteringRate: entitlement.metering_rate,
      meteringLimit: entitlement.metering_limit,
      currentUsage: Number(entitlement.current_usage),
      usagePercent: Math.round(usagePercent * 100) / 100,
      expiresAt: entitlement.expires_at,
      isOverLimit: entitlement.metering_limit > 0 && entitlement.current_usage > entitlement.metering_limit,
      isNearLimit: entitlement.metering_limit > 0 && usagePercent >= 80,
    };
  }
}
