import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ApiSubscription } from '../entities/api-subscription.entity';
import { ApiProduct } from '../entities/api-product.entity';
import { ApiKey } from '../entities/api-key.entity';
import { ApiUsage } from '../entities/api-usage.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { ApiSubscriptionStatus, ApiSubscriptionPlan } from '../entities/api-subscription.entity';
import { ApiKeyStatus } from '../entities/api-key.entity';
import { ApiUsageStatus } from '../entities/api-usage.entity';

export interface SubscriptionAnalytics {
  subscriptionId: string;
  period: { start: Date; end: Date };
  requests: {
    total: number;
    successful: number;
    errors: number;
    rate_limited: number;
    by_endpoint: Record<string, number>;
    by_method: Record<string, number>;
    by_status_code: Record<string, number>;
  };
  performance: {
    avg_response_time_ms: number;
    p50_response_time_ms: number;
    p95_response_time_ms: number;
    p99_response_time_ms: number;
    throughput_rps: number;
  };
  quotas: {
    used: Record<string, number>;
    limits: Record<string, number>;
    utilization: Record<string, number>;
  };
  billing: {
    base_cost: number;
    usage_charges: number;
    total_cost: number;
    currency: string;
  };
}

export interface UsageAlert {
  subscriptionId: string;
  alertType: 'quota_warning' | 'quota_exceeded' | 'rate_limit_warning' | 'rate_limit_exceeded' | 'error_spike' | 'latency_spike' | 'unusual_pattern';
  severity: 'info' | 'warning' | 'critical';
  message: string;
  metric: string;
  currentValue: number;
  threshold: number;
  timestamp: Date;
}

export interface SubscriptionRecommendation {
  subscriptionId: string;
  type: 'upgrade' | 'downgrade' | 'optimize' | 'security';
  title: string;
  description: string;
  impact: 'low' | 'medium' | 'high';
  estimatedSavings?: number;
  estimatedCost?: number;
  actionRequired: boolean;
}

@Injectable()
export class ApiSubscriptionService {
  private readonly logger = new Logger(ApiSubscriptionService.name);

  constructor(
    @InjectRepository(ApiSubscription)
    private readonly subscriptionRepo: Repository<ApiSubscription>,
    @InjectRepository(ApiProduct)
    private readonly productRepo: Repository<ApiProduct>,
    @InjectRepository(ApiKey)
    private readonly apiKeyRepo: Repository<ApiKey>,
    @InjectRepository(ApiUsage)
    private readonly usageRepo: Repository<ApiUsage>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getSubscriptionAnalytics(
    organizationId: string,
    subscriptionId: string,
    period: { start: Date; end: Date },
  ): Promise<SubscriptionAnalytics> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId },
      relations: ['api_product', 'api_key'],
    });
    if (!subscription) throw new Error('Subscription not found');

    const product = subscription.api_product;
    const plan = product.pricing?.plans?.find(p => p.id === subscription.plan) || product.pricing?.plans?.[0];

    // Get usage data
    const usage = await this.usageRepo.find({
      where: {
        organization_id: organizationId,
        api_subscription_id: subscriptionId,
        timestamp: Between(period.start, period.end),
      },
    });

    const requests = {
      total: usage.length,
      successful: usage.filter(u => u.status === ApiUsageStatus.SUCCESS).length,
      errors: usage.filter(u => u.status === ApiUsageStatus.ERROR).length,
      rate_limited: usage.filter(u => u.status === ApiUsageStatus.RATE_LIMITED).length,
      by_endpoint: {} as Record<string, number>,
      by_method: {} as Record<string, number>,
      by_status_code: {} as Record<string, number>,
    };

    const responseTimes: number[] = [];

    for (const u of usage) {
      requests.by_endpoint[u.endpoint || u.path] = (requests.by_endpoint[u.endpoint || u.path] || 0) + 1;
      requests.by_method[u.method] = (requests.by_method[u.method] || 0) + 1;
      requests.by_status_code[u.status_code] = (requests.by_status_code[u.status_code] || 0) + 1;

      if (u.response_time_ms !== null) {
        responseTimes.push(u.response_time_ms);
      }
    }

    responseTimes.sort((a, b) => a - b);
    const avgResponseTime = responseTimes.length > 0
      ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length
      : 0;
    const p50 = responseTimes[Math.floor(responseTimes.length * 0.5)] || 0;
    const p95 = responseTimes[Math.floor(responseTimes.length * 0.95)] || 0;
    const p99 = responseTimes[Math.floor(responseTimes.length * 0.99)] || 0;

    const durationHours = (period.end.getTime() - period.start.getTime()) / (1000 * 60 * 60);
    const throughput = durationHours > 0 ? usage.length / (durationHours * 3600) : 0;

    // Quota utilization
    const quotasUsed: Record<string, number> = {};
    const quotasLimits = { ...plan?.quota_limits, ...subscription.quota_limits };
    for (const u of usage) {
      quotasUsed[u.endpoint || u.path] = (quotasUsed[u.endpoint || u.path] || 0) + 1;
    }
    const quotasUtilization: Record<string, number> = {};
    for (const [key, limit] of Object.entries(quotasLimits)) {
      quotasUtilization[key] = limit > 0 ? ((quotasUsed[key] || 0) / limit) * 100 : 0;
    }

    // Billing
    const baseCost = plan?.price || 0;
    let usageCharges = 0;
    if (plan?.overage_rate) {
      for (const [key, used] of Object.entries(quotasUsed)) {
        const limit = quotasLimits[key] || 0;
        if (used > limit) {
          usageCharges += (used - limit) * (plan.overage_rate || 0);
        }
      }
    }

    return {
      subscriptionId,
      period,
      requests,
      performance: {
        avg_response_time_ms: Math.round(avgResponseTime * 100) / 100,
        p50_response_time_ms: Math.round(p50 * 100) / 100,
        p95_response_time_ms: Math.round(p95 * 100) / 100,
        p99_response_time_ms: Math.round(p99 * 100) / 100,
        throughput_rps: Math.round(throughput * 100) / 100,
      },
      quotas: {
        used: quotasUsed,
        limits: quotasLimits,
        utilization: quotasUtilization,
      },
      billing: {
        base_cost: baseCost,
        usage_charges: Math.round(usageCharges * 100) / 100,
        total_cost: Math.round((baseCost + usageCharges) * 100) / 100,
        currency: product.pricing?.currency || 'USD',
      },
    };
  }

  async checkUsageAlerts(
    organizationId: string,
    subscriptionId: string,
  ): Promise<UsageAlert[]> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId },
      relations: ['api_product'],
    });
    if (!subscription) throw new Error('Subscription not found');

    const product = subscription.api_product;
    const plan = product.pricing?.plans?.find(p => p.id === subscription.plan) || product.pricing?.plans?.[0];
    const alerts: UsageAlert[] = [];

    // Get recent usage (last hour)
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const recentUsage = await this.usageRepo.find({
      where: {
        organization_id: organizationId,
        api_subscription_id: subscriptionId,
        timestamp: Between(since, new Date()),
      },
    });

    // Quota alerts
    for (const [quotaKey, limit] of Object.entries(plan?.quota_limits || {})) {
      const used = recentUsage.filter(u => u.endpoint === quotaKey || u.path === quotaKey).length;
      const utilization = limit > 0 ? (used / limit) * 100 : 0;

      if (utilization >= 100) {
        alerts.push({
          subscriptionId,
          alertType: 'quota_exceeded',
          severity: 'critical',
          message: `Quota exceeded for ${quotaKey}: ${used}/${limit}`,
          metric: 'quota',
          currentValue: used,
          threshold: limit,
          timestamp: new Date(),
        });
      } else if (utilization >= 80) {
        alerts.push({
          subscriptionId,
          alertType: 'quota_warning',
          severity: 'warning',
          message: `Quota at ${utilization.toFixed(1)}% for ${quotaKey}`,
          metric: 'quota',
          currentValue: used,
          threshold: limit,
          timestamp: new Date(),
        });
      }
    }

    // Rate limit alerts
    const rateLimited = recentUsage.filter(u => u.status === ApiUsageStatus.RATE_LIMITED).length;
    if (rateLimited > 0) {
      const rate = (rateLimited / recentUsage.length) * 100;
      if (rate > 5) {
        alerts.push({
          subscriptionId,
          alertType: 'rate_limit_exceeded',
          severity: 'critical',
          message: `${rate.toFixed(1)}% of requests rate limited`,
          metric: 'rate_limit',
          currentValue: rateLimited,
          threshold: recentUsage.length * 0.05,
          timestamp: new Date(),
        });
      } else if (rate > 1) {
        alerts.push({
          subscriptionId,
          alertType: 'rate_limit_warning',
          severity: 'warning',
          message: `${rate.toFixed(1)}% of requests rate limited`,
          metric: 'rate_limit',
          currentValue: rateLimited,
          threshold: recentUsage.length * 0.01,
          timestamp: new Date(),
        });
      }
    }

    // Error spike
    const errors = recentUsage.filter(u => u.status === ApiUsageStatus.ERROR).length;
    const errorRate = recentUsage.length > 0 ? errors / recentUsage.length : 0;
    if (errorRate > 0.1) { // 10% error rate
      alerts.push({
        subscriptionId,
        alertType: 'error_spike',
        severity: errorRate > 0.5 ? 'critical' : 'warning',
        message: `Error rate at ${(errorRate * 100).toFixed(1)}%`,
        metric: 'error_rate',
        currentValue: errorRate * 100,
        threshold: 10,
        timestamp: new Date(),
      });
    }

    // Latency spike
    const responseTimes = recentUsage.filter(u => u.response_time_ms !== null).map(u => u.response_time_ms!);
    if (responseTimes.length > 10) {
      const avg = responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length;
      const p95 = responseTimes.sort((a, b) => a - b)[Math.floor(responseTimes.length * 0.95)];
      if (p95 > 5000) { // 5 seconds
        alerts.push({
          subscriptionId,
          alertType: 'latency_spike',
          severity: 'warning',
          message: `P95 latency at ${p95}ms`,
          metric: 'latency_p95',
          currentValue: p95,
          threshold: 5000,
          timestamp: new Date(),
        });
      }
    }

    // Unusual pattern detection (simplified)
    const hourlyCounts = new Map<string, number>();
    for (const u of recentUsage) {
      const hour = new Date(u.timestamp).toISOString().slice(0, 13);
      hourlyCounts.set(hour, (hourlyCounts.get(hour) || 0) + 1);
    }
    const counts = Array.from(hourlyCounts.values());
    if (counts.length > 1) {
      const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
      const max = Math.max(...counts);
      if (max > avg * 5) {
        alerts.push({
          subscriptionId,
          alertType: 'unusual_pattern',
          severity: 'info',
          message: `Traffic spike detected: ${max} requests in an hour (avg: ${avg.toFixed(1)})`,
          metric: 'traffic',
          currentValue: max,
          threshold: avg * 3,
          timestamp: new Date(),
        });
      }
    }

    return alerts;
  }

  async getSubscriptionRecommendations(
    organizationId: string,
    subscriptionId: string,
  ): Promise<SubscriptionRecommendation[]> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId },
      relations: ['api_product'],
    });
    if (!subscription) throw new Error('Subscription not found');

    const product = subscription.api_product;
    const plan = product.pricing?.plans?.find(p => p.id === subscription.plan) || product.pricing?.plans?.[0];
    const recommendations: SubscriptionRecommendation[] = [];

    // Get usage for last 30 days
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const usage = await this.usageRepo.find({
      where: {
        organization_id: organizationId,
        api_subscription_id: subscriptionId,
        timestamp: Between(since, new Date()),
      },
    });

    if (usage.length === 0) {
      recommendations.push({
        subscriptionId,
        type: 'downgrade',
        title: 'Consider Free Plan',
        description: 'No API usage detected in the last 30 days. Consider downgrading to the Free plan to save costs.',
        impact: 'high',
        estimatedSavings: plan?.price || 0,
        actionRequired: true,
      });
      return recommendations;
    }

    // Calculate utilization
    const quotasUsed: Record<string, number> = {};
    for (const u of usage) {
      quotasUsed[u.endpoint || u.path] = (quotasUsed[u.endpoint || u.path] || 0) + 1;
    }

    let maxUtilization = 0;
    for (const [key, limit] of Object.entries(plan?.quota_limits || {})) {
      const used = quotasUsed[key] || 0;
      const utilization = limit > 0 ? (used / limit) * 100 : 0;
      maxUtilization = Math.max(maxUtilization, utilization);
    }

    // Upgrade recommendation
    if (maxUtilization > 80) {
      const nextPlan = product.pricing?.plans?.find(p => p.price > (plan?.price || 0));
      if (nextPlan) {
        recommendations.push({
          subscriptionId,
          type: 'upgrade',
          title: `Upgrade to ${nextPlan.name}`,
          description: `Current utilization at ${maxUtilization.toFixed(1)}%. Upgrading to ${nextPlan.name} would provide higher limits and prevent rate limiting.`,
          impact: 'high',
          estimatedCost: nextPlan.price - (plan?.price || 0),
          actionRequired: true,
        });
      }
    }

    // Downgrade recommendation
    if (maxUtilization < 20 && plan?.price > 0) {
      const lowerPlan = product.pricing?.plans?.filter(p => p.price < (plan?.price || 0)).sort((a, b) => b.price - a.price)[0];
      if (lowerPlan) {
        recommendations.push({
          subscriptionId,
          type: 'downgrade',
          title: `Downgrade to ${lowerPlan.name}`,
          description: `Current utilization only ${maxUtilization.toFixed(1)}%. Downgrading to ${lowerPlan.name} would save money while meeting your needs.`,
          impact: 'medium',
          estimatedSavings: (plan?.price || 0) - lowerPlan.price,
          actionRequired: false,
        });
      }
    }

    // Security recommendations
    const apiKey = subscription.api_key_id ? await this.apiKeyRepo.findOneBy({ id: subscription.api_key_id }) : null;
    if (apiKey) {
      if (!apiKey.allowed_ips?.length && !apiKey.allowed_origins?.length) {
        recommendations.push({
          subscriptionId,
          type: 'security',
          title: 'Restrict API Key Access',
          description: 'No IP or origin restrictions configured. Add allowed IPs/origins to prevent unauthorized use.',
          impact: 'high',
          actionRequired: true,
        });
      }

      if (apiKey.expires_at && apiKey.expires_at < new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)) {
        recommendations.push({
          subscriptionId,
          type: 'security',
          title: 'API Key Expiring Soon',
          description: `API key expires on ${apiKey.expires_at.toDateString()}. Rotate the key to avoid service disruption.`,
          impact: 'high',
          actionRequired: true,
        });
      }
    }

    // Optimization
    const errorRate = usage.length > 0 ? usage.filter(u => u.status === ApiUsageStatus.ERROR).length / usage.length : 0;
    if (errorRate > 0.05) {
      recommendations.push({
        subscriptionId,
        type: 'optimize',
        title: 'High Error Rate Detected',
        description: `Error rate at ${(errorRate * 100).toFixed(1)}%. Review error patterns and implement retry logic or fix integration issues.`,
        impact: 'medium',
        actionRequired: true,
      });
    }

    const avgLatency = usage.filter(u => u.response_time_ms !== null).map(u => u.response_time_ms!);
    if (avgLatency.length > 0) {
      const avg = avgLatency.reduce((a, b) => a + b, 0) / avgLatency.length;
      if (avg > 2000) {
        recommendations.push({
          subscriptionId,
          type: 'optimize',
          title: 'High Latency',
          description: `Average response time is ${avg.toFixed(0)}ms. Consider caching, optimizing queries, or upgrading infrastructure.`,
          impact: 'medium',
          actionRequired: false,
        });
      }
    }

    return recommendations;
  }

  async renewSubscription(organizationId: string, subscriptionId: string): Promise<ApiSubscription> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId },
    });
    if (!subscription) throw new Error('Subscription not found');

    if (subscription.status === ApiSubscriptionStatus.CANCELLED) {
      throw new Error('Cannot renew cancelled subscription');
    }

    const now = new Date();
    const periodEnd = subscription.current_period_end || now;

    // Extend by one billing cycle
    let newPeriodEnd: Date;
    if (subscription.plan === ApiSubscriptionPlan.FREE) {
      newPeriodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0); // End of month
    } else {
      newPeriodEnd = new Date(periodEnd.getTime() + 30 * 24 * 60 * 60 * 1000); // Approximate month
    }

    subscription.current_period_start = periodEnd;
    subscription.current_period_end = newPeriodEnd;
    subscription.status = ApiSubscriptionStatus.ACTIVE;
    subscription.cancelled_at = null;
    subscription.cancellation_reason = null;

    const saved = await this.subscriptionRepo.save(subscription);
    this.eventEmitter.emit('api.subscription.renewed', { subscription: saved });
    return saved;
  }

  async changePlan(
    organizationId: string,
    subscriptionId: string,
    newPlan: ApiSubscriptionPlan,
    prorate: boolean = true,
  ): Promise<{
    subscription: ApiSubscription;
    proratedCharge: number;
    effectiveDate: Date;
  }> {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId, organization_id: organizationId },
      relations: ['api_product'],
    });
    if (!subscription) throw new Error('Subscription not found');

    const product = subscription.api_product;
    const currentPlan = product.pricing?.plans?.find(p => p.id === subscription.plan);
    const newPlanConfig = product.pricing?.plans?.find(p => p.id === newPlan);

    if (!currentPlan || !newPlanConfig) throw new Error('Invalid plan');

    let proratedCharge = 0;
    let effectiveDate = new Date();
    const now = new Date();

    if (prorate && newPlanConfig.price !== currentPlan.price) {
      const periodEnd = subscription.current_period_end || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const daysRemaining = Math.max(0, Math.ceil((periodEnd.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)));
      const daysInPeriod = 30;

      const dailyRateDiff = (newPlanConfig.price - currentPlan.price) / daysInPeriod;
      proratedCharge = dailyRateDiff * daysRemaining;

      if (proratedCharge > 0) {
        effectiveDate = now; // Immediate upgrade
      } else {
        effectiveDate = periodEnd; // Downgrade at period end
      }
    } else {
      effectiveDate = subscription.current_period_end || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    }

    subscription.plan = newPlan;
    subscription.quota_limits = { ...subscription.quota_limits, ...newPlanConfig.quota_limits };
    subscription.current_period_end = effectiveDate;

    if (proratedCharge > 0) {
      subscription.usage_charges += proratedCharge;
    }

    const saved = await this.subscriptionRepo.save(subscription);
    this.eventEmitter.emit('api.subscription.plan_changed', {
      subscription: saved,
      oldPlan: currentPlan.id,
      newPlan: newPlanConfig.id,
      proratedCharge,
      effectiveDate,
    });

    return { subscription: saved, proratedCharge, effectiveDate };
  }

  async getSubscriberSubscriptions(organizationId: string, subscriberId: string): Promise<ApiSubscription[]> {
    return this.subscriptionRepo.find({
      where: { organization_id: organizationId, subscriber_id: subscriberId },
      relations: ['api_product', 'api_key'],
      order: { created_at: 'DESC' },
    });
  }
}
