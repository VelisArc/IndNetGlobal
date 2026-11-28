import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';
import { Tenant } from '../entities/tenant.entity';
import { TenantUsage } from '../entities/tenant-usage.entity';
import { TenantUsageMetricType } from '../entities/tenant-usage.entity';
import { TenantFeature, TenantFeatureStatus } from '../entities/tenant-feature.entity';
import { TenantTier } from '../entities/tenant.entity';
import { Subscription } from '../../subscription/entities/subscription.entity';
import { TenantBillingInvoiceEntity } from '../entities/tenant-billing-invoice.entity';

export interface BillingPlan {
  tier: TenantTier;
  name: string;
  monthly_price: number;
  annual_price: number;
  currency: string;
  included: {
    users: number;
    storage_gb: number;
    api_calls_per_month: number;
    webhooks: number;
    integrations: number;
    custom_domains: number;
    teams: number;
    projects: number;
    file_size_mb: number;
    concurrent_jobs: number;
  };
  overage_rates: {
    per_user?: number;
    per_gb_storage?: number;
    per_1k_api_calls?: number;
    per_webhook?: number;
    per_integration?: number;
    per_custom_domain?: number;
    per_team?: number;
    per_project?: number;
  };
  features: string[];
}

export interface TenantBillingInfo {
  tenant_id: string;
  tenant_name: string;
  tier: TenantTier;
  current_period_start: Date;
  current_period_end: Date;
  subscription_status: string;
  base_price: number;
  currency: string;
  usage_charges: Array<{
    metric: string;
    quantity: number;
    unit_price: number;
    total: number;
  }>;
  total_due: number;
  next_billing_date: Date;
}

export interface Invoice {
  id: string;
  tenant_id: string;
  tenant_name: string;
  billing_email: string;
  issue_date: Date;
  due_date: Date;
  period_start: Date;
  period_end: Date;
  status: InvoiceStatus;
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
  line_items: InvoiceLineItem[];
  payments: InvoicePayment[];
  pdf_url?: string;
}

export enum InvoiceStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  PAID = 'paid',
  OVERDUE = 'overdue',
  VOIDED = 'voided',
  REFUNDED = 'refunded',
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
  metadata?: Record<string, any>;
}

export interface InvoicePayment {
  id: string;
  amount: number;
  currency: string;
  payment_method: string;
  transaction_id: string;
  paid_at: Date;
  status: 'completed' | 'pending' | 'failed' | 'refunded';
}

export interface UsageBillingConfig {
  tier: TenantTier;
  billing_cycle: 'monthly' | 'annual';
  prorate: boolean;
  grace_period_days: number;
  payment_terms_days: number;
  auto_charge: boolean;
  dunning_config: {
    enabled: boolean;
    reminder_days: number[];
    suspension_day: number;
    cancellation_day: number;
  };
}

@Injectable()
export class TenantBillingService {
  private readonly logger = new Logger(TenantBillingService.name);
  private billingPlans: Map<TenantTier, BillingPlan> = new Map();

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
    @InjectRepository(TenantUsage)
    private readonly usageRepo: Repository<TenantUsage>,
    @InjectRepository(TenantFeature)
    private readonly featureRepo: Repository<TenantFeature>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(TenantBillingInvoiceEntity)
    private readonly invoiceRepo: Repository<TenantBillingInvoiceEntity>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.initializeBillingPlans();
  }

  private initializeBillingPlans(): void {
    this.billingPlans.set(TenantTier.FREE, {
      tier: TenantTier.FREE,
      name: 'Free',
      monthly_price: 0,
      annual_price: 0,
      currency: 'USD',
      included: { users: 5, storage_gb: 1, api_calls_per_month: 10000, webhooks: 5, integrations: 3, custom_domains: 0, teams: 1, projects: 3, file_size_mb: 10, concurrent_jobs: 2 },
      overage_rates: {},
      features: ['core_platform', 'user_management', 'basic_analytics', 'api_access', 'webhooks'],
    });

    this.billingPlans.set(TenantTier.STARTER, {
      tier: TenantTier.STARTER,
      name: 'Starter',
      monthly_price: 49,
      annual_price: 490,
      currency: 'USD',
      included: { users: 25, storage_gb: 10, api_calls_per_month: 100000, webhooks: 20, integrations: 10, custom_domains: 1, teams: 5, projects: 20, file_size_mb: 100, concurrent_jobs: 10 },
      overage_rates: { per_user: 2, per_gb_storage: 0.5, per_1k_api_calls: 0.1, per_webhook: 1, per_integration: 5, per_custom_domain: 10, per_team: 5, per_project: 2 },
      features: ['core_platform', 'user_management', 'basic_analytics', 'advanced_analytics', 'custom_branding', 'email_templates', 'api_access', 'webhooks'],
    });

    this.billingPlans.set(TenantTier.PROFESSIONAL, {
      tier: TenantTier.PROFESSIONAL,
      name: 'Professional',
      monthly_price: 199,
      annual_price: 1990,
      currency: 'USD',
      included: { users: 100, storage_gb: 100, api_calls_per_month: 1000000, webhooks: 100, integrations: 50, custom_domains: 5, teams: 20, projects: 100, file_size_mb: 500, concurrent_jobs: 50 },
      overage_rates: { per_user: 1.5, per_gb_storage: 0.3, per_1k_api_calls: 0.05, per_webhook: 0.5, per_integration: 3, per_custom_domain: 5, per_team: 3, per_project: 1 },
      features: ['core_platform', 'user_management', 'basic_analytics', 'advanced_analytics', 'custom_branding', 'email_templates', 'sso', 'audit_logs', 'data_export', 'custom_domains', 'api_access', 'webhooks'],
    });

    this.billingPlans.set(TenantTier.ENTERPRISE, {
      tier: TenantTier.ENTERPRISE,
      name: 'Enterprise',
      monthly_price: 999,
      annual_price: 9990,
      currency: 'USD',
      included: { users: 1000, storage_gb: 1000, api_calls_per_month: 10000000, webhooks: 500, integrations: 200, custom_domains: 20, teams: 100, projects: 500, file_size_mb: 2000, concurrent_jobs: 200 },
      overage_rates: { per_user: 1, per_gb_storage: 0.2, per_1k_api_calls: 0.02, per_webhook: 0.2, per_integration: 1, per_custom_domain: 2, per_team: 1, per_project: 0.5 },
      features: ['core_platform', 'user_management', 'basic_analytics', 'advanced_analytics', 'custom_branding', 'email_templates', 'sso', 'audit_logs', 'data_export', 'custom_domains', 'dedicated_infrastructure', 'advanced_security', 'priority_support', 'custom_integrations', 'sla_guarantee', 'api_access', 'webhooks'],
    });

    this.billingPlans.set(TenantTier.CUSTOM, {
      tier: TenantTier.CUSTOM,
      name: 'Custom',
      monthly_price: 0,
      annual_price: 0,
      currency: 'USD',
      included: { users: 0, storage_gb: 0, api_calls_per_month: 0, webhooks: 0, integrations: 0, custom_domains: 0, teams: 0, projects: 0, file_size_mb: 0, concurrent_jobs: 0 },
      overage_rates: {},
      features: [],
    });
  }

  getBillingPlan(tier: TenantTier): BillingPlan | undefined {
    return this.billingPlans.get(tier);
  }

  getAllBillingPlans(): BillingPlan[] {
    return Array.from(this.billingPlans.values());
  }

  async calculateTenantBilling(tenantId: string): Promise<TenantBillingInfo> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const plan = this.getBillingPlan(tenant.tier);
    if (!plan) throw new Error(`No billing plan for tier ${tenant.tier}`);

    // Get current billing period
    const now = new Date();
    const periodStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const periodEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    // Get usage for current period
    const usage = await this.usageRepo.find({
      where: {
        tenant_id: tenantId,
        period_start: periodStart,
        period_end: periodEnd,
      },
    });

    const usageCharges: TenantBillingInfo['usage_charges'] = [];
    let totalUsageCharges = 0;

    if (plan.overage_rates) {
      // Check each metric for overages
      const usageMap = new Map(usage.map(u => [u.metric_type, u.value]));

      // Users overage
      if (plan.overage_rates.per_user && tenant.current_users > plan.included.users) {
        const overage = tenant.current_users - plan.included.users;
        const charge = overage * plan.overage_rates.per_user;
        usageCharges.push({
          metric: 'Additional Users',
          quantity: overage,
          unit_price: plan.overage_rates.per_user,
          total: charge,
        });
        totalUsageCharges += charge;
      }

      // Storage overage
      if (plan.overage_rates.per_gb_storage) {
        const storageGb = tenant.current_storage_bytes / (1024 * 1024 * 1024);
        if (storageGb > plan.included.storage_gb) {
          const overage = storageGb - plan.included.storage_gb;
          const charge = overage * plan.overage_rates.per_gb_storage;
          usageCharges.push({
            metric: 'Additional Storage (GB)',
            quantity: Math.round(overage * 100) / 100,
            unit_price: plan.overage_rates.per_gb_storage,
            total: charge,
          });
          totalUsageCharges += charge;
        }
      }

      // API calls overage
      if (plan.overage_rates.per_1k_api_calls) {
        const apiCalls = usageMap.get(TenantUsageMetricType.API_CALLS) || tenant.current_api_calls_this_month;
        if (apiCalls > plan.included.api_calls_per_month) {
          const overage = apiCalls - plan.included.api_calls_per_month;
          const charge = (overage / 1000) * plan.overage_rates.per_1k_api_calls;
          usageCharges.push({
            metric: 'Additional API Calls (per 1K)',
            quantity: Math.ceil(overage / 1000),
            unit_price: plan.overage_rates.per_1k_api_calls,
            total: charge,
          });
          totalUsageCharges += charge;
        }
      }

      // Custom domains overage
      if (plan.overage_rates.per_custom_domain) {
        const customDomains = await this.usageRepo.findOne({
          where: { tenant_id: tenantId, metric_type: TenantUsageMetricType.CUSTOM_DOMAINS, period_start: periodStart, period_end: periodEnd },
        });
        const count = customDomains?.value || 0;
        if (count > plan.included.custom_domains) {
          const overage = count - plan.included.custom_domains;
          const charge = overage * plan.overage_rates.per_custom_domain;
          usageCharges.push({
            metric: 'Additional Custom Domains',
            quantity: overage,
            unit_price: plan.overage_rates.per_custom_domain,
            total: charge,
          });
          totalUsageCharges += charge;
        }
      }
    }

    const basePrice = plan.monthly_price;
    const totalDue = basePrice + totalUsageCharges;

    return {
      tenant_id: tenant.id,
      tenant_name: tenant.name,
      tier: tenant.tier,
      current_period_start: periodStart,
      current_period_end: periodEnd,
      subscription_status: tenant.subscription_id ? 'active' : 'trial',
      base_price: basePrice,
      currency: plan.currency,
      usage_charges: usageCharges,
      total_due: totalDue,
      next_billing_date: new Date(now.getFullYear(), now.getMonth() + 1, 1),
    };
  }

  async generateInvoice(tenantId: string, periodStart?: Date, periodEnd?: Date): Promise<Invoice> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const billing = await this.calculateTenantBilling(tenantId);

    const start = periodStart || billing.current_period_start;
    const end = periodEnd || billing.current_period_end;
    const existing = await this.invoiceRepo.findOne({
      where: { tenant_id: tenantId, period_start: start, period_end: end },
    });
    if (existing) return this.toInvoice(existing);

    const dueDate = new Date(end.getTime() + 30 * 24 * 60 * 60 * 1000); // Net 30

    const lineItems: InvoiceLineItem[] = [
      {
        id: `line-${Date.now()}-1`,
        description: `${billing.tier} Plan - Monthly`,
        quantity: 1,
        unit_price: billing.base_price,
        total: billing.base_price,
        metadata: { type: 'subscription', tier: billing.tier },
      },
    ];

    for (const usage of billing.usage_charges) {
      lineItems.push({
        id: `line-${Date.now()}-${lineItems.length + 1}`,
        description: usage.metric,
        quantity: usage.quantity,
        unit_price: usage.unit_price,
        total: usage.total,
        metadata: { type: 'usage', metric: usage.metric },
      });
    }

    const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
    const tax = 0; // Would calculate based on tenant location
    const total = subtotal + tax;

    const invoice = this.invoiceRepo.create({
      tenant_id: tenant.id,
      tenant_name: tenant.name,
      billing_email: tenant.billing_email || '',
      issue_date: new Date(),
      due_date: dueDate,
      period_start: start,
      period_end: end,
      status: total > 0 ? InvoiceStatus.PENDING : InvoiceStatus.PAID,
      currency: billing.currency,
      subtotal,
      tax,
      total,
      line_items: lineItems,
      payments: [],
    });

    let saved: TenantBillingInvoiceEntity;
    try {
      saved = await this.invoiceRepo.save(invoice);
    } catch (error) {
      // Concurrent invoice generation for the same tenant/period is
      // idempotent: return the row created by the winning request.
      const concurrentlyCreated = await this.invoiceRepo.findOne({
        where: { tenant_id: tenantId, period_start: start, period_end: end },
      });
      if (!concurrentlyCreated) throw error;
      saved = concurrentlyCreated;
    }

    const persistedInvoice = this.toInvoice(saved);
    this.eventEmitter.emit('billing.invoice.generated', { invoice: persistedInvoice, tenant });
    return persistedInvoice;
  }

  async getUpcomingInvoices(tenantId: string): Promise<Invoice[]> {
    const invoices = await this.invoiceRepo.find({
      where: {
        tenant_id: tenantId,
        status: In([InvoiceStatus.DRAFT, InvoiceStatus.PENDING]),
        due_date: MoreThanOrEqual(new Date()),
      },
      order: { due_date: 'ASC', issue_date: 'DESC' },
    });
    return invoices.map((invoice) => this.toInvoice(invoice));
  }

  async recordPayment(
    tenantId: string,
    invoiceId: string,
    payment: Omit<InvoicePayment, 'id' | 'paid_at'>,
  ): Promise<Invoice> {
    const invoice = await this.invoiceRepo.findOneBy({ id: invoiceId, tenant_id: tenantId });
    if (!invoice) throw new NotFoundException('Invoice not found');
    if ([InvoiceStatus.PAID, InvoiceStatus.VOIDED, InvoiceStatus.REFUNDED].includes(invoice.status as InvoiceStatus)) {
      throw new ConflictException(`Cannot record payment for an invoice with status ${invoice.status}`);
    }

    const amount = Number(payment.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Payment amount must be greater than zero');
    }
    if (
      typeof payment.currency !== 'string' ||
      payment.currency.toUpperCase() !== invoice.currency.toUpperCase()
    ) {
      throw new BadRequestException(`Payment currency must be ${invoice.currency}`);
    }
    if (!payment.transaction_id?.trim()) {
      throw new BadRequestException('transaction_id is required');
    }
    if (payment.status === 'refunded') {
      throw new BadRequestException('Refunds must use the invoice refund workflow');
    }

    const payments = this.parseArray<InvoicePayment>(invoice.payments);
    const existingPayment = payments.find((entry) => entry.transaction_id === payment.transaction_id);
    if (existingPayment) {
      if (
        Number(existingPayment.amount) !== amount ||
        existingPayment.currency.toUpperCase() !== payment.currency.toUpperCase()
      ) {
        throw new ConflictException('transaction_id has already been used for a different payment');
      }
      return this.toInvoice(invoice);
    }

    const completedAmount = payments
      .filter((entry) => entry.status === 'completed')
      .reduce((sum, entry) => sum + Number(entry.amount), 0);
    const remaining = Math.max(0, Number(invoice.total) - completedAmount);
    if (payment.status === 'completed' && amount > remaining + 0.005) {
      throw new BadRequestException(`Payment exceeds the outstanding balance of ${remaining.toFixed(2)} ${invoice.currency}`);
    }

    payments.push({
      ...payment,
      id: randomUUID(),
      amount,
      currency: invoice.currency,
      paid_at: new Date(),
    });
    invoice.payments = payments as unknown as Array<Record<string, any>>;

    if (payment.status === 'completed' && completedAmount + amount >= Number(invoice.total) - 0.005) {
      invoice.status = InvoiceStatus.PAID;
    }

    const saved = await this.invoiceRepo.save(invoice);
    const persistedInvoice = this.toInvoice(saved);
    this.eventEmitter.emit('billing.payment.recorded', {
      invoice: persistedInvoice,
      payment: payments[payments.length - 1],
    });
    if (persistedInvoice.status === InvoiceStatus.PAID) {
      this.eventEmitter.emit('billing.invoice.paid', { invoice: persistedInvoice });
    }
    return persistedInvoice;
  }

  private toInvoice(entity: TenantBillingInvoiceEntity): Invoice {
    return {
      id: entity.id,
      tenant_id: entity.tenant_id,
      tenant_name: entity.tenant_name,
      billing_email: entity.billing_email,
      issue_date: new Date(entity.issue_date),
      due_date: new Date(entity.due_date),
      period_start: new Date(entity.period_start),
      period_end: new Date(entity.period_end),
      status: entity.status as InvoiceStatus,
      currency: entity.currency,
      subtotal: Number(entity.subtotal),
      tax: Number(entity.tax),
      total: Number(entity.total),
      line_items: this.parseArray<InvoiceLineItem>(entity.line_items),
      payments: this.parseArray<InvoicePayment>(entity.payments).map((payment) => ({
        ...payment,
        amount: Number(payment.amount),
        paid_at: new Date(payment.paid_at),
      })),
      pdf_url: entity.pdf_url || undefined,
    };
  }

  private parseArray<T>(value: unknown): T[] {
    if (Array.isArray(value)) return value as T[];
    if (typeof value === 'string') {
      try {
        const parsed: unknown = JSON.parse(value);
        return Array.isArray(parsed) ? parsed as T[] : [];
      } catch {
        return [];
      }
    }
    return [];
  }

  async getTenantBillingHistory(tenantId: string, limit: number = 12): Promise<TenantBillingInfo[]> {
    const history: TenantBillingInfo[] = [];
    const now = new Date();

    for (let i = 0; i < limit; i++) {
      const periodStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const periodEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);

      try {
        const billing = await this.calculateTenantBillingForPeriod(tenantId, periodStart, periodEnd);
        history.push(billing);
      } catch {
        break;
      }
    }

    return history;
  }

  private async calculateTenantBillingForPeriod(
    tenantId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<TenantBillingInfo> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const plan = this.getBillingPlan(tenant.tier);
    if (!plan) throw new Error(`No billing plan for tier ${tenant.tier}`);

    const usage = await this.usageRepo.find({
      where: {
        tenant_id: tenantId,
        period_start: periodStart,
        period_end: periodEnd,
      },
    });

    // Simplified calculation for historical periods
    return {
      tenant_id: tenant.id,
      tenant_name: tenant.name,
      tier: tenant.tier,
      current_period_start: periodStart,
      current_period_end: periodEnd,
      subscription_status: 'historical',
      base_price: plan.monthly_price,
      currency: plan.currency,
      usage_charges: [],
      total_due: plan.monthly_price,
      next_billing_date: new Date(periodEnd.getTime() + 24 * 60 * 60 * 1000),
    };
  }

  async applyDunningProcess(): Promise<{
    reminders_sent: number;
    suspensions_scheduled: number;
    cancellations_scheduled: number;
  }> {
    const tenants = await this.tenantRepo.find({
      where: { status: In(['active', 'trial']) },
    });

    let remindersSent = 0;
    let suspensionsScheduled = 0;
    let cancellationsScheduled = 0;

    for (const tenant of tenants) {
      const plan = this.getBillingPlan(tenant.tier);
      if (!plan || plan.monthly_price === 0) continue; // Free tier

      // Check for overdue invoices
      // In production, would query invoice storage
      // For now, simulate based on usage overages
      const billing = await this.calculateTenantBilling(tenant.id);
      if (billing.total_due > billing.base_price) {
        // Has usage overages - send reminders
        remindersSent++;
        this.eventEmitter.emit('billing.dunning.reminder', { tenant, billing });
      }
    }

    return { reminders_sent: remindersSent, suspensions_scheduled: suspensionsScheduled, cancellations_scheduled: cancellationsScheduled };
  }

  async upgradeTier(tenantId: string, newTier: TenantTier, billingCycle: 'monthly' | 'annual' = 'monthly'): Promise<{
    tenant: Tenant;
    prorated_charge: number;
    next_billing_date: Date;
  }> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const currentPlan = this.getBillingPlan(tenant.tier);
    const newPlan = this.getBillingPlan(newTier);

    if (!currentPlan || !newPlan) throw new Error('Invalid tier');

    // Calculate prorated charge
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysRemaining = daysInMonth - now.getDate();

    const currentDailyRate = currentPlan.monthly_price / daysInMonth;
    const newDailyRate = newPlan.monthly_price / daysInMonth;
    const dailyDifference = newDailyRate - currentDailyRate;
    const proratedCharge = dailyDifference * daysRemaining;

    // Update tenant
    tenant.tier = newTier;
    tenant.limits = { ...tenant.limits, ...newPlan.included };

    // Update features
    const newFeatures = this.getDefaultFeaturesForTier(newTier);
    for (const feature of newFeatures) {
      let existing = await this.featureRepo.findOneBy({ tenant_id: tenantId, feature_key: feature.key });
      if (!existing) {
        existing = this.featureRepo.create({
          tenant_id: tenantId,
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

    const saved = await this.tenantRepo.save(tenant);
    this.eventEmitter.emit('billing.tier.upgraded', { tenant: saved, from: currentPlan.tier, to: newTier, proratedCharge });

    return {
      tenant: saved,
      prorated_charge: Math.max(0, proratedCharge),
      next_billing_date: new Date(now.getFullYear(), now.getMonth() + 1, 1),
    };
  }

  async downgradeTier(tenantId: string, newTier: TenantTier): Promise<{
    tenant: Tenant;
    credit: number;
    effective_date: Date;
  }> {
    const tenant = await this.tenantRepo.findOneBy({ id: tenantId });
    if (!tenant) throw new Error('Tenant not found');

    const currentPlan = this.getBillingPlan(tenant.tier);
    const newPlan = this.getBillingPlan(newTier);

    if (!currentPlan || !newPlan) throw new Error('Invalid tier');
    if (newPlan.monthly_price >= currentPlan.monthly_price) {
      throw new Error('New tier must be lower than current tier');
    }

    // Calculate credit for remaining period
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysRemaining = daysInMonth - now.getDate();

    const currentDailyRate = currentPlan.monthly_price / daysInMonth;
    const newDailyRate = newPlan.monthly_price / daysInMonth;
    const dailyDifference = currentDailyRate - newDailyRate;
    const credit = dailyDifference * daysRemaining;

    // Schedule downgrade for next billing cycle
    const effectiveDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    tenant.tier = newTier;
    tenant.limits = { ...tenant.limits, ...newPlan.included };

    // Update features (disable enterprise features)
    const newFeatures = this.getDefaultFeaturesForTier(newTier);
    for (const feature of newFeatures) {
      let existing = await this.featureRepo.findOneBy({ tenant_id: tenantId, feature_key: feature.key });
      if (existing) {
        existing.status = feature.defaultEnabled ? TenantFeatureStatus.ENABLED : TenantFeatureStatus.DISABLED;
        await this.featureRepo.save(existing);
      }
    }

    const saved = await this.tenantRepo.save(tenant);
    this.eventEmitter.emit('billing.tier.downgraded', { tenant: saved, from: currentPlan.tier, to: newTier, credit, effectiveDate });

    return { tenant: saved, credit, effective_date: effectiveDate };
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
    // Same as in multi-tenancy service
    const baseFeatures = [
      { key: 'core_platform', name: 'Core Platform', description: 'Core platform access', type: TenantFeatureType.MODULE, defaultEnabled: true },
      { key: 'user_management', name: 'User Management', description: 'User and team management', type: TenantFeatureType.MODULE, defaultEnabled: true },
      { key: 'basic_analytics', name: 'Basic Analytics', description: 'Basic reporting and dashboards', type: TenantFeatureType.MODULE, defaultEnabled: true },
      { key: 'api_access', name: 'API Access', description: 'REST API access', type: TenantFeatureType.API, defaultEnabled: true },
      { key: 'webhooks', name: 'Webhooks', description: 'Outbound webhook notifications', type: TenantFeatureType.INTEGRATION, defaultEnabled: true },
    ];

    const tierFeatures: Record<TenantTier, Array<typeof baseFeatures[0]>> = {
      [TenantTier.FREE]: baseFeatures,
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
      [TenantTier.CUSTOM]: baseFeatures,
    };

    return tierFeatures[tier] || baseFeatures;
  }
}

import { TenantFeatureType } from '../entities/tenant-feature.entity';
