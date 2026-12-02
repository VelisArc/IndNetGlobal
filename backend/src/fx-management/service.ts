import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FxRate, FxConversion, FxGainLoss } from './entities';

@Injectable()
export class FxManagementService {
  constructor(
    @InjectRepository(FxRate)
    private readonly rateRepo: Repository<FxRate>,
    @InjectRepository(FxConversion)
    private readonly conversionRepo: Repository<FxConversion>,
    @InjectRepository(FxGainLoss)
    private readonly gainLossRepo: Repository<FxGainLoss>,
  ) {}

  async listRates(base?: string, quote?: string): Promise<FxRate[]> {
    const where: any = {};
    if (base) where.base_currency = base;
    if (quote) where.quote_currency = quote;
    return this.rateRepo.find({ where, order: { effective_at: 'DESC' } });
  }

  async upsertRate(data: any): Promise<FxRate> {
    const existing = await this.rateRepo.findOne({
      where: {
        base_currency: data.base_currency,
        quote_currency: data.quote_currency,
        effective_at: data.effective_at ?? new Date(),
      },
    });
    if (existing) {
      existing.rate = data.rate;
      existing.rate_type = data.rate_type ?? existing.rate_type;
      existing.source = data.source ?? null;
      existing.fetched_at = new Date();
      return this.rateRepo.save(existing);
    }
    const rate = this.rateRepo.create({
      base_currency: data.base_currency,
      quote_currency: data.quote_currency,
      rate: data.rate,
      rate_type: data.rate_type ?? 'spot',
      source: data.source ?? null,
      effective_at: data.effective_at ?? new Date(),
      fetched_at: new Date(),
    });
    return this.rateRepo.save(rate);
  }

  async convert(
    organizationId: string,
    actorId: string,
    data: any,
  ): Promise<FxConversion> {
    const rate = await this.rateRepo.findOne({
      where: {
        base_currency: data.from_currency,
        quote_currency: data.to_currency,
      },
      order: { effective_at: 'DESC' },
    });
    if (!rate) throw new NotFoundException('FX rate not found for currency pair');
    const fromAmount = Number(data.from_amount);
    const toAmount = Number((fromAmount * Number(rate.rate)).toFixed(4));
    const fee = Number(data.fee_amount ?? 0);
    const conversion = this.conversionRepo.create({
      organization_id: organizationId,
      from_currency: data.from_currency,
      to_currency: data.to_currency,
      from_amount: fromAmount,
      rate: Number(rate.rate),
      to_amount: toAmount,
      fee_amount: fee,
      fee_currency: data.fee_currency ?? 'INR',
      status: 'completed',
      reference: data.reference ?? null,
      notes: data.notes ?? null,
      created_by: actorId,
    });
    return this.conversionRepo.save(conversion);
  }

  async listConversions(organizationId: string): Promise<FxConversion[]> {
    return this.conversionRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async listGainLoss(organizationId: string): Promise<FxGainLoss[]> {
    return this.gainLossRepo.find({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });
  }

  async upsertGainLoss(
    organizationId: string,
    data: any,
  ): Promise<FxGainLoss> {
    const existing = await this.gainLossRepo.findOne({
      where: {
        organization_id: organizationId,
        currency: data.currency,
        accounting_period: data.accounting_period,
      },
    });
    if (existing) {
      existing.realized_gain = data.realized_gain ?? existing.realized_gain;
      existing.realized_loss = data.realized_loss ?? existing.realized_loss;
      existing.unrealized_gain = data.unrealized_gain ?? existing.unrealized_gain;
      existing.unrealized_loss = data.unrealized_loss ?? existing.unrealized_loss;
      existing.period_start = data.period_start ?? existing.period_start;
      existing.period_end = data.period_end ?? existing.period_end;
      return this.gainLossRepo.save(existing);
    }
    const gl = this.gainLossRepo.create({
      organization_id: organizationId,
      currency: data.currency,
      accounting_period: data.accounting_period,
      realized_gain: data.realized_gain ?? 0,
      realized_loss: data.realized_loss ?? 0,
      unrealized_gain: data.unrealized_gain ?? 0,
      unrealized_loss: data.unrealized_loss ?? 0,
      period_start: data.period_start,
      period_end: data.period_end,
    });
    return this.gainLossRepo.save(gl);
  }
}
