import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { FxConversion } from './entities/fx-conversion.entity';
import { FxGainLoss } from './entities/fx-gain-loss.entity';
import { FX_RATE_TYPES, FxRate, FxRateType } from './entities/fx-rate.entity';
import {
  convertAmount,
  normalizeCurrency,
  resolveRate,
  roundMoney,
  validAccountingPeriod,
} from './fx-math.util';

export interface FxActor {
  id: string;
  organization_id: string;
}

export interface UpsertRateInput {
  base_currency?: unknown;
  quote_currency?: unknown;
  rate?: unknown;
  rate_type?: unknown;
  source?: unknown;
  effective_at?: unknown;
}

export interface ConvertInput {
  from_currency?: unknown;
  to_currency?: unknown;
  from_amount?: unknown;
  note?: unknown;
}

export interface UpsertGainLossInput {
  currency?: unknown;
  accounting_period?: unknown;
  realized_gain?: unknown;
  unrealized_gain?: unknown;
  notes?: unknown;
}

function finiteNumber(value: unknown, field: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${field} must be a finite number`);
  return parsed;
}

function rateValue(value: unknown): number {
  const parsed = finiteNumber(value, 'rate');
  if (parsed <= 0) throw new Error('rate must be greater than zero');
  return roundMoney(parsed, 8);
}

@Injectable()
export class FxManagementService {
  constructor(
    @InjectRepository(FxRate)
    private readonly rates: Repository<FxRate>,
    @InjectRepository(FxConversion)
    private readonly conversions: Repository<FxConversion>,
    @InjectRepository(FxGainLoss)
    private readonly gainLoss: Repository<FxGainLoss>,
    private readonly audit: AuditService,
  ) {}

  async listRates(organizationId: string, base?: string, quote?: string): Promise<FxRate[]> {
    const where: Record<string, unknown> = { organization_id: organizationId };
    if (base) where.base_currency = normalizeCurrency(base);
    if (quote) where.quote_currency = normalizeCurrency(quote);
    const rows = await this.rates.find({ where, order: { base_currency: 'ASC', quote_currency: 'ASC' } });
    return rows.map((row) => ({ ...row, rate: Number(row.rate) }));
  }

  async upsertRate(actor: FxActor, input: UpsertRateInput): Promise<FxRate> {
    const base = normalizeCurrency(input?.base_currency);
    const quote = normalizeCurrency(input?.quote_currency);
    if (base === quote) throw new Error('base_currency and quote_currency must differ');
    const rate = rateValue(input?.rate);
    const rateType = String(input?.rate_type || 'manual') as FxRateType;
    if (!FX_RATE_TYPES.includes(rateType as any)) {
      throw new Error(`rate_type must be one of ${FX_RATE_TYPES.join(', ')}`);
    }
    const source = String(input?.source || '').slice(0, 120);
    const effectiveAt = input?.effective_at ? new Date(String(input.effective_at)) : null;
    if (effectiveAt && Number.isNaN(effectiveAt.getTime())) {
      throw new Error('effective_at must be a valid date');
    }

    const existing = await this.rates.findOne({
      where: { organization_id: actor.organization_id, base_currency: base, quote_currency: quote },
    });
    const saved = await this.rates.save({
      ...(existing || {}),
      organization_id: actor.organization_id,
      base_currency: base,
      quote_currency: quote,
      rate,
      rate_type: rateType,
      source,
      effective_at: effectiveAt,
    } as FxRate);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: existing ? 'fx_rate.updated' : 'fx_rate.created',
      resource_type: 'fx_rate',
      resource_id: saved.id,
      metadata: { pair: `${base}/${quote}`, rate },
    });
    return { ...saved, rate: Number(saved.rate) };
  }

  async convert(actor: FxActor, input: ConvertInput): Promise<FxConversion & { rate_source: string }> {
    const from = normalizeCurrency(input?.from_currency);
    const to = normalizeCurrency(input?.to_currency);
    const amount = finiteNumber(input?.from_amount, 'from_amount');
    if (amount <= 0) throw new Error('from_amount must be greater than zero');

    const stored = await this.rates.find({ where: { organization_id: actor.organization_id } });
    const resolved = resolveRate(stored as any, from, to);
    if (!resolved) {
      throw new Error(`No stored FX rate can convert ${from} to ${to}; add the pair or a USD cross rate first`);
    }
    const toAmount = convertAmount(amount, resolved.rate);
    const note = String(input?.note || '').slice(0, 500);
    const conversion = await this.conversions.save(
      this.conversions.create({
        organization_id: actor.organization_id,
        from_currency: from,
        to_currency: to,
        from_amount: roundMoney(amount),
        to_amount: toAmount,
        rate_used: roundMoney(resolved.rate, 8),
        rate_source: resolved.source,
        created_by: actor.id,
        note,
      }),
    );
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'fx_conversion.recorded',
      resource_type: 'fx_conversion',
      resource_id: conversion.id,
      metadata: { pair: `${from}/${to}`, amount, to_amount: toAmount, source: resolved.source },
    });
    return {
      ...conversion,
      from_amount: Number(conversion.from_amount),
      to_amount: Number(conversion.to_amount),
      rate_used: Number(conversion.rate_used),
    };
  }

  async listConversions(organizationId: string): Promise<FxConversion[]> {
    const rows = await this.conversions.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
      take: 500,
    });
    return rows.map((row) => ({
      ...row,
      from_amount: Number(row.from_amount),
      to_amount: Number(row.to_amount),
      rate_used: Number(row.rate_used),
    }));
  }

  async listGainLoss(organizationId: string): Promise<FxGainLoss[]> {
    const rows = await this.gainLoss.find({
      where: { organization_id: organizationId },
      order: { accounting_period: 'DESC', currency: 'ASC' },
    });
    return rows.map((row) => ({
      ...row,
      realized_gain: Number(row.realized_gain),
      unrealized_gain: Number(row.unrealized_gain),
    }));
  }

  async upsertGainLoss(actor: FxActor, input: UpsertGainLossInput): Promise<FxGainLoss> {
    const currency = normalizeCurrency(input?.currency);
    const accountingPeriod = validAccountingPeriod(input?.accounting_period);
    const realized = finiteNumber(input?.realized_gain ?? 0, 'realized_gain');
    const unrealized = finiteNumber(input?.unrealized_gain ?? 0, 'unrealized_gain');
    const notes = String(input?.notes || '').slice(0, 1000);
    const existing = await this.gainLoss.findOne({
      where: {
        organization_id: actor.organization_id,
        currency,
        accounting_period: accountingPeriod,
      },
    });
    const saved = await this.gainLoss.save({
      ...(existing || {}),
      organization_id: actor.organization_id,
      currency,
      accounting_period: accountingPeriod,
      realized_gain: roundMoney(realized),
      unrealized_gain: roundMoney(unrealized),
      notes,
    } as FxGainLoss);
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: existing ? 'fx_gain_loss.updated' : 'fx_gain_loss.created',
      resource_type: 'fx_gain_loss',
      resource_id: saved.id,
      metadata: { currency, accounting_period: accountingPeriod },
    });
    return { ...saved, realized_gain: Number(saved.realized_gain), unrealized_gain: Number(saved.unrealized_gain) };
  }

  async summary(organizationId: string): Promise<{
    rate_count: number;
    conversion_count: number;
    converted_amount: number;
    realized_gain: number;
    unrealized_gain: number;
  }> {
    const [rateCount, conversionCount, amount, gain] = await Promise.all([
      this.rates.count({ where: { organization_id: organizationId } }),
      this.conversions.count({ where: { organization_id: organizationId } }),
      this.conversions
        .createQueryBuilder('conversion')
        .select('COALESCE(SUM(conversion.from_amount), 0)', 'total')
        .where('conversion.organization_id = :organizationId', { organizationId })
        .getRawOne<{ total: string }>(),
      this.gainLoss
        .createQueryBuilder('gain_loss')
        .select('COALESCE(SUM(gain_loss.realized_gain), 0)', 'realized')
        .addSelect('COALESCE(SUM(gain_loss.unrealized_gain), 0)', 'unrealized')
        .where('gain_loss.organization_id = :organizationId', { organizationId })
        .getRawOne<{ realized: string; unrealized: string }>(),
    ]);
    return {
      rate_count: rateCount,
      conversion_count: conversionCount,
      converted_amount: roundMoney(Number(amount?.total || 0)),
      realized_gain: roundMoney(Number(gain?.realized || 0)),
      unrealized_gain: roundMoney(Number(gain?.unrealized || 0)),
    };
  }
}
