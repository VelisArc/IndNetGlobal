import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import {
  FxRate,
  FxRateSource,
} from './entities/fx-rate.entity';
import { TaxRule, TaxType, TaxRuleStatus } from './entities/tax-rule.entity';
import {
  DunningRule,
  DunningLevel,
  DunningStatus,
} from './entities/dunning-rule.entity';
import { AgingBucket, AgingType, AgingFrequency } from './entities/aging-bucket.entity';
import {
  MultiCurrencyAccount,
  AccountStatus,
} from './entities/multi-currency-account.entity';
import { AuditService } from '../audit/audit.service';
import {
  requireString,
  requireNumber,
  requireFields,
  optionalUuid,
} from '../utils/validation.util';

interface Actor {
  id: string;
  organization_id: string;
}

const DEFAULT_CURRENCY = process.env.DEFAULT_CURRENCY || 'INR';

@Injectable()
export class FinancialManagementService {
  private readonly logger = new Logger(FinancialManagementService.name);

  constructor(
    @InjectRepository(FxRate)
    private readonly fxRateRepo: Repository<FxRate>,
    @InjectRepository(TaxRule)
    private readonly taxRuleRepo: Repository<TaxRule>,
    @InjectRepository(DunningRule)
    private readonly dunningRuleRepo: Repository<DunningRule>,
    @InjectRepository(AgingBucket)
    private readonly agingBucketRepo: Repository<AgingBucket>,
    @InjectRepository(MultiCurrencyAccount)
    private readonly accountRepo: Repository<MultiCurrencyAccount>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  // ========================================================================
  // FX Rates
  // ========================================================================

  async listFxRates(
    orgId: string,
    filters: { base_currency?: string; target_currency?: string; source?: string } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.base_currency) where.base_currency = filters.base_currency;
    if (filters.target_currency) where.target_currency = filters.target_currency;
    if (filters.source) where.source = filters.source;

    return this.fxRateRepo.find({
      where,
      order: { effective_date: 'DESC', created_at: 'DESC' },
      take: 200,
    });
  }

  async setFxRate(
    actor: Actor,
    dto: {
      base_currency: string;
      target_currency: string;
      rate: number;
      source?: FxRateSource;
      effective_date?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(dto, ['base_currency', 'target_currency', 'rate']);
    const base = requireString(dto.base_currency, 'base_currency', { min: 3, max: 3 }).toUpperCase();
    const target = requireString(dto.target_currency, 'target_currency', { min: 3, max: 3 }).toUpperCase();
    const rate = requireNumber(dto.rate, 'rate', { min: 0 });

    if (base === target) {
      throw new BadRequestException('Base and target currencies must differ');
    }

    const effectiveDate = dto.effective_date
      ? new Date(dto.effective_date)
      : new Date();

    // Idempotency: update existing rate for same currencies + date
    const existing = await this.fxRateRepo.findOne({
      where: {
        organization_id: orgId,
        base_currency: base,
        target_currency: target,
        effective_date: effectiveDate,
      },
    });

    if (existing) {
      existing.rate = rate;
      existing.source = dto.source || FxRateSource.MANUAL;
      existing.fetched_at = new Date();
      existing.fetched_by = actor.id || null;
      const saved = await this.fxRateRepo.save(existing);
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'finance.fx_rate_updated',
        resource_type: 'fx_rate',
        resource_id: saved.id,
        metadata: { base_currency: base, target_currency: target, rate },
      });
      return saved;
    }

    const fxRate = this.fxRateRepo.create({
      organization_id: orgId,
      base_currency: base,
      target_currency: target,
      rate,
      source: dto.source || FxRateSource.MANUAL,
      effective_date: effectiveDate,
      fetched_at: new Date(),
      fetched_by: actor.id || null,
    });
    const saved = await this.fxRateRepo.save(fxRate);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'finance.fx_rate_created',
      resource_type: 'fx_rate',
      resource_id: saved.id,
      metadata: { base_currency: base, target_currency: target, rate },
    });

    return saved;
  }

  async convertCurrency(
    orgId: string,
    dto: { amount: number; from_currency: string; to_currency: string; as_of_date?: string },
  ) {
    const amount = requireNumber(dto.amount, 'amount', { min: 0 });
    const from = requireString(dto.from_currency, 'from_currency', { min: 3, max: 3 }).toUpperCase();
    const to = requireString(dto.to_currency, 'to_currency', { min: 3, max: 3 }).toUpperCase();

    if (from === to) {
      return { amount, from_currency: from, to_currency: to, rate: 1, converted_amount: amount };
    }

    const asOf = dto.as_of_date ? new Date(dto.as_of_date) : new Date();

    const rate = await this.fxRateRepo.findOne({
      where: {
        organization_id: orgId,
        base_currency: from,
        target_currency: to,
      },
      order: { effective_date: 'DESC' },
    });

    if (!rate) {
      throw new BadRequestException(
        `No FX rate found for ${from} -> ${to}. Configure a rate first.`,
      );
    }

    const convertedAmount = Math.round(amount * rate.rate * 100) / 100;

    return {
      amount,
      from_currency: from,
      to_currency: to,
      rate: Number(rate.rate),
      converted_amount: convertedAmount,
      effective_date: rate.effective_date,
      source: rate.source,
    };
  }

  // ========================================================================
  // Tax Rules
  // ========================================================================

  async listTaxRules(orgId: string, filters: { tax_type?: string; status?: string } = {}) {
    const where: any = { organization_id: orgId };
    if (filters.tax_type) where.tax_type = filters.tax_type;
    if (filters.status) where.status = filters.status;

    return this.taxRuleRepo.find({ where, order: { rule_name: 'ASC' } });
  }

  async createTaxRule(actor: Actor, dto: any) {
    const orgId = actor.organization_id;
    requireFields(dto, ['rule_name', 'tax_type', 'rate_percent']);
    const ruleName = requireString(dto.rule_name, 'rule_name', { min: 2, max: 100 });

    if (!Object.values(TaxType).includes(dto.tax_type)) {
      throw new BadRequestException(
        `Invalid tax_type. Valid: ${Object.values(TaxType).join(', ')}`,
      );
    }
    const rate = requireNumber(dto.rate_percent, 'rate_percent', { min: 0, max: 100 });

    const taxRule = this.taxRuleRepo.create({
      organization_id: orgId,
      rule_name: ruleName,
      tax_type: dto.tax_type,
      rate_percent: rate,
      country_code: dto.country_code || null,
      state_code: dto.state_code || null,
      tax_code: dto.tax_code || null,
      is_inclusive: Boolean(dto.is_inclusive),
      applies_to_goods: dto.applies_to_goods !== false,
      applies_to_services: dto.applies_to_services !== false,
      effective_from: dto.effective_from ? new Date(dto.effective_from) : new Date(),
      effective_to: dto.effective_to ? new Date(dto.effective_to) : null,
      status: dto.status || TaxRuleStatus.ACTIVE,
      exemptions: dto.exemptions || {},
      created_by: actor.id || null,
    });
    const saved = await this.taxRuleRepo.save(taxRule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'finance.tax_rule_created',
      resource_type: 'tax_rule',
      resource_id: saved.id,
      metadata: { rule_name: saved.rule_name, tax_type: saved.tax_type, rate_percent: saved.rate_percent },
    });

    return saved;
  }

  async calculateTax(
    orgId: string,
    dto: {
      amount: number;
      tax_type?: string;
      country_code?: string;
      state_code?: string;
      is_inclusive?: boolean;
    },
  ) {
    const amount = requireNumber(dto.amount, 'amount', { min: 0 });

    const where: any = {
      organization_id: orgId,
      status: TaxRuleStatus.ACTIVE,
    };
    if (dto.tax_type) where.tax_type = dto.tax_type;
    if (dto.country_code) where.country_code = dto.country_code;
    if (dto.state_code) where.state_code = dto.state_code;

    const rules = await this.taxRuleRepo.find({ where });
    const applicable = rules.filter((r) => {
      const now = new Date();
      const from = new Date(r.effective_from);
      const to = r.effective_to ? new Date(r.effective_to) : null;
      return now >= from && (!to || now <= to);
    });

    if (applicable.length === 0) {
      return {
        amount,
        tax_amount: 0,
        tax_rate: 0,
        tax_type: 'none',
        applied_rules: [],
        is_inclusive: false,
        total: amount,
      };
    }

    let totalTax = 0;
    const appliedRules: Array<{
      rule_name: string;
      tax_type: string;
      rate_percent: number;
      tax_amount: number;
    }> = [];

    for (const rule of applicable) {
      const taxAmount = rule.is_inclusive
        ? Math.round((amount * rule.rate_percent) / (100 + rule.rate_percent) * 100) / 100
        : Math.round(amount * rule.rate_percent / 100 * 100) / 100;
      totalTax += taxAmount;
      appliedRules.push({
        rule_name: rule.rule_name,
        tax_type: rule.tax_type,
        rate_percent: Number(rule.rate_percent),
        tax_amount: taxAmount,
      });
    }

    const total = ruleInclusive(applicable)
      ? amount
      : Math.round((amount + totalTax) * 100) / 100;

    return {
      amount,
      tax_amount: Math.round(totalTax * 100) / 100,
      tax_rate: appliedRules.reduce((sum, r) => sum + r.rate_percent, 0),
      tax_type: applicable.map((r) => r.tax_type).join(', '),
      applied_rules: appliedRules,
      is_inclusive: applicable.some((r) => r.is_inclusive),
      total,
    };
  }

  // ========================================================================
  // Dunning Rules
  // ========================================================================

  async listDunningRules(orgId: string) {
    return this.dunningRuleRepo.find({
      where: { organization_id: orgId },
      order: { days_overdue_from: 'ASC' },
    });
  }

  async createDunningRule(actor: Actor, dto: any) {
    const orgId = actor.organization_id;
    requireFields(dto, ['dunning_level', 'level_name', 'days_overdue_from', 'days_overdue_to']);

    if (!Object.values(DunningLevel).includes(dto.dunning_level)) {
      throw new BadRequestException(
        `Invalid dunning_level. Valid: ${Object.values(DunningLevel).join(', ')}`,
      );
    }

    const fromDays = requireNumber(dto.days_overdue_from, 'days_overdue_from', { min: 0 });
    const toDays = requireNumber(dto.days_overdue_to, 'days_overdue_to', { min: 0 });

    if (toDays < fromDays) {
      throw new BadRequestException('days_overdue_to must be >= days_overdue_from');
    }

    const existing = await this.dunningRuleRepo.findOne({
      where: {
        organization_id: orgId,
        dunning_level: dto.dunning_level,
        status: DunningStatus.ACTIVE,
      },
    });
    if (existing) {
      throw new ConflictException(
        `An active dunning rule already exists for level ${dto.dunning_level}`,
      );
    }

    const rule = this.dunningRuleRepo.create({
      organization_id: orgId,
      dunning_level: dto.dunning_level,
      level_name: requireString(dto.level_name, 'level_name', { min: 2, max: 100 }),
      days_overdue_from: fromDays,
      days_overdue_to: toDays,
      reminder_interval_days: requireNumber(
        dto.reminder_interval_days,
        'reminder_interval_days',
        { min: 1 },
      ) || 7,
      max_reminders: requireNumber(dto.max_reminders, 'max_reminders', { min: 1 }) || 3,
      email_subject_template:
        dto.email_subject_template || 'Payment Reminder: Invoice {{invoice_number}}',
      email_body_template:
        dto.email_body_template || 'Dear {{customer_name}}, your invoice {{invoice_number}} of {{amount}} is {{days_overdue}} days overdue.',
      send_email: dto.send_email !== false,
      send_sms: Boolean(dto.send_sms),
      escalate_to_collection: Boolean(dto.escalate_to_collection),
      status: dto.status || DunningStatus.ACTIVE,
      created_by: actor.id || null,
    });
    const saved = await this.dunningRuleRepo.save(rule);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'finance.dunning_rule_created',
      resource_type: 'dunning_rule',
      resource_id: saved.id,
      metadata: { dunning_level: saved.dunning_level, level_name: saved.level_name },
    });

    return saved;
  }

  async evaluateDunning(
    orgId: string,
    dto: { days_overdue: number; invoice_id?: string; customer_name?: string; amount?: number },
  ) {
    const daysOverdue = requireNumber(dto.days_overdue, 'days_overdue', { min: 0 });

    const rules = await this.dunningRuleRepo.find({
      where: { organization_id: orgId, status: DunningStatus.ACTIVE },
      order: { days_overdue_from: 'ASC' },
    });

    const applicable = rules.find(
      (r) => daysOverdue >= r.days_overdue_from && daysOverdue <= r.days_overdue_to,
    );

    if (!applicable) {
      return {
        days_overdue: daysOverdue,
        dunning_level: null,
        action: 'no_action',
        message: 'No dunning rule applies',
        template: null,
      };
    }

    return {
      days_overdue: daysOverdue,
      dunning_level: applicable.dunning_level,
      level_name: applicable.level_name,
      action: applicable.escalate_to_collection ? 'escalate_to_collection' : 'send_reminder',
      message: applicable.email_body_template
        .replace('{{customer_name}}', dto.customer_name || 'Customer')
        .replace('{{invoice_id}}', dto.invoice_id || '')
        .replace('{{amount}}', String(dto.amount || 0))
        .replace('{{days_overdue}}', String(daysOverdue)),
      template: {
        subject: applicable.email_subject_template,
        body: applicable.email_body_template,
        send_email: applicable.send_email,
        send_sms: applicable.send_sms,
      },
      max_reminders: applicable.max_reminders,
      reminder_interval_days: applicable.reminder_interval_days,
    };
  }

  // ========================================================================
  // Multi-Currency Accounts
  // ========================================================================

  async listAccounts(orgId: string) {
    return this.accountRepo.find({
      where: { organization_id: orgId },
      order: { account_name: 'ASC' },
    });
  }

  async createAccount(actor: Actor, dto: any) {
    const orgId = actor.organization_id;
    requireFields(dto, ['account_name', 'currency']);
    const currency = requireString(dto.currency, 'currency', { min: 3, max: 3 }).toUpperCase();

    const account = this.accountRepo.create({
      organization_id: orgId,
      account_name: requireString(dto.account_name, 'account_name', { min: 2, max: 100 }),
      account_type: dto.account_type || 'operating',
      currency,
      balance: requireNumber(dto.balance, 'balance', { min: 0 }) || 0,
      blocked_balance: requireNumber(dto.blocked_balance, 'blocked_balance', { min: 0 }) || 0,
      status: dto.status || AccountStatus.ACTIVE,
      bank_name: dto.bank_name || null,
      account_number: dto.account_number || null,
      ifsc_code: dto.ifsc_code || null,
      swift_code: dto.swift_code || null,
      metadata: dto.metadata || {},
      created_by: actor.id || null,
    });
    const saved = await this.accountRepo.save(account);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'finance.account_created',
      resource_type: 'multi_currency_account',
      resource_id: saved.id,
      metadata: { account_name: saved.account_name, currency: saved.currency },
    });

    return saved;
  }

  async convertAccountBalance(
    orgId: string,
    accountId: string,
    dto: { target_currency: string; as_of_date?: string },
  ) {
    const account = await this.accountRepo.findOne({
      where: { id: accountId, organization_id: orgId },
    });
    if (!account) throw new NotFoundException('Account not found');

    const conversion = await this.convertCurrency(orgId, {
      amount: Number(account.balance),
      from_currency: account.currency,
      to_currency: requireString(dto.target_currency, 'target_currency', { min: 3, max: 3 }).toUpperCase(),
      as_of_date: dto.as_of_date,
    });

    return {
      account_id: accountId,
      account_name: account.account_name,
      source_currency: account.currency,
      source_balance: Number(account.balance),
      target_currency: conversion.to_currency,
      target_balance: conversion.converted_amount,
      rate: conversion.rate,
      as_of_date: conversion.effective_date,
    };
  }

  // ========================================================================
  // Aging Buckets
  // ========================================================================

  async listAgingBuckets(
    orgId: string,
    filters: { aging_type?: string; as_of_date?: string } = {},
  ) {
    const where: any = { organization_id: orgId };
    if (filters.aging_type) where.aging_type = filters.aging_type;

    return this.agingBucketRepo.find({
      where,
      order: { as_of_date: 'DESC', bucket_name: 'ASC' },
    });
  }

  async generateAgingReport(
    actor: Actor,
    dto: {
      aging_type: AgingType;
      as_of_date: string;
      customer_or_supplier_id?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(dto, ['aging_type', 'as_of_date']);

    if (!Object.values(AgingType).includes(dto.aging_type)) {
      throw new BadRequestException(
        `Invalid aging_type. Valid: ${Object.values(AgingType).join(', ')}`,
      );
    }

    const asOfDate = new Date(dto.as_of_date);
    const buckets = await this.agingBucketRepo.find({
      where: { organization_id: orgId, aging_type: dto.aging_type },
      order: { days_from: 'ASC' },
    });

    // If no standard buckets exist, create default ones
    if (buckets.length === 0) {
      const defaultBuckets = [
        { bucket_name: 'Current', days_from: 0, days_to: 0 },
        { bucket_name: '1-30 Days', days_from: 1, days_to: 30 },
        { bucket_name: '31-60 Days', days_from: 31, days_to: 60 },
        { bucket_name: '61-90 Days', days_from: 61, days_to: 90 },
        { bucket_name: '91-180 Days', days_from: 91, days_to: 180 },
        { bucket_name: '180+ Days', days_from: 181, days_to: 99999 },
      ];
      const saved = await this.agingBucketRepo.save(
        defaultBuckets.map((b) =>
          this.agingBucketRepo.create({
            organization_id: orgId,
            aging_type: dto.aging_type,
            ...b,
            total_amount: 0,
            invoice_count: 0,
            as_of_date: asOfDate,
            frequency: AgingFrequency.MONTHLY,
          }),
        ),
      );
      return {
        aging_type: dto.aging_type,
        as_of_date: asOfDate,
        buckets: saved.map((b) => ({
          bucket_name: b.bucket_name,
          days_from: b.days_from,
          days_to: b.days_to,
          total_amount: Number(b.total_amount),
          invoice_count: b.invoice_count,
        })),
        grand_total: 0,
        total_invoices: 0,
      };
    }

    const grandTotal = buckets.reduce(
      (sum, b) => sum + Number(b.total_amount),
      0,
    );
    const totalInvoices = buckets.reduce((sum, b) => sum + b.invoice_count, 0);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'finance.aging_report_generated',
      resource_type: 'aging_bucket',
      metadata: {
        aging_type: dto.aging_type,
        as_of_date: dto.as_of_date,
        grand_total: grandTotal,
      },
    });

    return {
      aging_type: dto.aging_type,
      as_of_date: asOfDate,
      buckets: buckets.map((b) => ({
        bucket_name: b.bucket_name,
        days_from: b.days_from,
        days_to: b.days_to,
        total_amount: Number(b.total_amount),
        invoice_count: b.invoice_count,
      })),
      grand_total: Math.round(grandTotal * 100) / 100,
      total_invoices: totalInvoices,
    };
  }
}

function ruleInclusive(rules: any[]): boolean {
  return rules.some((r) => r.is_inclusive);
}
