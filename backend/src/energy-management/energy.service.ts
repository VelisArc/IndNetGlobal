import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';

import { EnergyEvent, EnergyMeter, EnergyReading, EnergyTarget } from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  costPerUnit,
  emission,
  energyMix,
  intensity,
  periodOf,
  renewableShare,
  round,
  scopeTotals,
  targetProgress,
} from './energy-math.util';

export interface EnergyActor {
  id: string;
  organization_id: string;
}

const MAX_ROWS = 500;

/** Energy & carbon accounting: meters, readings, targets and analytics. */
@Injectable()
export class EnergyService {
  private readonly logger = new Logger(EnergyService.name);

  constructor(
    @InjectRepository(EnergyMeter)
    private readonly meters: Repository<EnergyMeter>,
    @InjectRepository(EnergyReading)
    private readonly readings: Repository<EnergyReading>,
    @InjectRepository(EnergyTarget)
    private readonly targets: Repository<EnergyTarget>,
    @InjectRepository(EnergyEvent)
    private readonly events: Repository<EnergyEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): EnergyActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: EnergyActor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.audit.log({
        organization_id: actor.organization_id,
        actor_user_id: actor.id,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Energy audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(
    organizationId: string,
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(organizationId, topic, data);
    } catch (error) {
      this.logger.warn(`Energy event ${topic} failed: ${String(error)}`);
    }
  }

  private async event(
    organizationId: string,
    actorId: string,
    action: string,
    detail?: string,
    meterId?: string,
  ): Promise<void> {
    await this.events.save(
      this.events.create({
        organizationId,
        meterId: meterId || null,
        action,
        detail: detail || null,
        actorId,
      }),
    );
  }

  private async meterOrThrow(organizationId: string, id: string) {
    const meter = await this.meters.findOne({ where: { id, organizationId } });
    if (!meter) throw new NotFoundException('Energy meter not found');
    return meter;
  }

  async createMeter(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.meters.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Meter code ${code} already exists`);
    const meter = this.meters.create({
      organizationId,
      code,
      name,
      energyType: input.energy_type as any,
      unit: String(input.unit || 'kWh'),
      location: input.location || null,
      isRenewable: Boolean(input.is_renewable),
      status: 'active',
    });
    const saved = await this.meters.save(meter);
    await this.event(organizationId, actor.id, 'meter_created', code, saved.id);
    await this.log(actor, 'energy.meter.created', 'energy_meter', saved.id, { code });
    await this.emit(organizationId, 'energy.meter.created', { meter_id: saved.id, code });
    return saved;
  }

  async listMeters(organizationId: string) {
    return this.meters.find({
      where: { organizationId },
      order: { code: 'ASC' },
    });
  }

  async recordReading(userId: string, organizationId: string, meterId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const meter = await this.meterOrThrow(organizationId, meterId);
    const period = periodOf(input.period);
    if (!/^\d{4}-\d{2}$/.test(period)) {
      throw new BadRequestException('period must be a valid YYYY-MM value');
    }
    const consumption = Number(input.consumption);
    if (!Number.isFinite(consumption) || consumption < 0) {
      throw new BadRequestException('consumption must be zero or positive');
    }
    const reading = this.readings.create({
      organizationId,
      meterId,
      period,
      consumption: round(consumption, 3),
      cost: round(Number(input.cost) || 0, 2),
      emissionFactor: round(Number(input.emission_factor) || 0, 6),
      scope: (Number(input.scope) || 2) as any,
      source: String(input.source || 'manual'),
    });
    const saved = await this.readings.save(reading);
    await this.event(
      organizationId,
      actor.id,
      'reading_recorded',
      `${period} · ${consumption} ${meter.unit}`,
      meterId,
    );
    await this.log(actor, 'energy.reading.recorded', 'energy_reading', saved.id, {
      meter_id: meterId,
      period,
    });
    await this.emit(organizationId, 'energy.reading.recorded', {
      reading_id: saved.id,
      meter_id: meterId,
      period,
    });
    return saved;
  }

  async listReadings(
    organizationId: string,
    filters: { meterId?: string; period?: string; page?: number; limit?: number } = {},
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(MAX_ROWS, Math.max(1, filters.limit || 50));
    const qb = this.readings
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (filters.meterId) qb.andWhere('r.meter_id = :meterId', { meterId: filters.meterId });
    if (filters.period) qb.andWhere('r.period = :period', { period: filters.period });
    const [items, total] = await qb
      .orderBy('r.period', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { items, total, page, limit };
  }

  async createTarget(userId: string, organizationId: string, input: any) {
    const actor = this.actor(userId, organizationId);
    const code = String(input.code || '').trim().toUpperCase();
    if (!code) throw new BadRequestException('code is required');
    const name = String(input.name || '').trim();
    if (!name) throw new BadRequestException('name is required');
    const duplicate = await this.targets.findOne({ where: { organizationId, code } });
    if (duplicate) throw new ConflictException(`Target code ${code} already exists`);
    const baseline = Number(input.baseline_value);
    const target = Number(input.target_value);
    if (!Number.isFinite(baseline) || baseline < 0) {
      throw new BadRequestException('baseline_value must be zero or positive');
    }
    if (!Number.isFinite(target) || target < 0) {
      throw new BadRequestException('target_value must be zero or positive');
    }
    const period = periodOf(input.baseline_period);
    if (!/^\d{4}-\d{2}$/.test(period)) {
      throw new BadRequestException('baseline_period must be a valid YYYY-MM value');
    }
    const record = this.targets.create({
      organizationId,
      code,
      name,
      baselinePeriod: period,
      baselineValue: round(baseline, 3),
      targetValue: round(target, 3),
      targetYear: Math.trunc(Number(input.target_year)),
      status: 'draft',
    });
    const saved = await this.targets.save(record);
    await this.event(organizationId, actor.id, 'target_created', code);
    await this.log(actor, 'energy.target.created', 'energy_target', saved.id, { code });
    return saved;
  }

  async activateTarget(userId: string, organizationId: string, id: string) {
    const actor = this.actor(userId, organizationId);
    const target = await this.targets.findOne({ where: { id, organizationId } });
    if (!target) throw new NotFoundException('Energy target not found');
    if (target.status !== 'draft') {
      throw new BadRequestException('Only a draft target can be activated');
    }
    target.status = 'active';
    const saved = await this.targets.save(target);
    await this.event(organizationId, actor.id, 'target_activated', target.code);
    await this.log(actor, 'energy.target.activated', 'energy_target', id);
    await this.emit(organizationId, 'energy.target.activated', { target_id: id });
    return saved;
  }

  async listTargets(organizationId: string) {
    return this.targets.find({
      where: { organizationId },
      order: { targetYear: 'ASC' },
    });
  }

  async getDashboard(organizationId: string, activityDenominator?: number) {
    const [meters, readings, targets] = await Promise.all([
      this.meters.find({ where: { organizationId } }),
      this.readings.find({ where: { organizationId } }),
      this.targets.find({ where: { organizationId } }),
    ]);
    const meterById = new Map(meters.map((meter) => [meter.id, meter]));
    const scopeReadings = readings.map((reading) => ({
      scope: reading.scope as any,
      emissions: emission(Number(reading.consumption), Number(reading.emissionFactor)),
    }));
    const totals = scopeTotals(scopeReadings);
    const totalConsumption = round(
      readings.reduce((sum, reading) => sum + Number(reading.consumption), 0),
      3,
    );
    const totalCost = round(
      readings.reduce((sum, reading) => sum + Number(reading.cost), 0),
      2,
    );
    const renewableConsumption = round(
      readings
        .filter((reading) => meterById.get(reading.meterId)?.isRenewable)
        .reduce((sum, reading) => sum + Number(reading.consumption), 0),
      3,
    );
    const mixByType: Record<string, number> = {};
    for (const reading of readings) {
      const type = meterById.get(reading.meterId)?.energyType || 'other';
      mixByType[type] = (mixByType[type] || 0) + Number(reading.consumption);
    }
    const mix = energyMix(mixByType);
    const currentPeriod = periodOf(new Date());
    const currentConsumption = round(
      readings
        .filter((reading) => reading.period === currentPeriod)
        .reduce((sum, reading) => sum + Number(reading.consumption), 0),
      3,
    );
    const targetViews = targets.map((target) => ({
      id: target.id,
      code: target.code,
      name: target.name,
      status: target.status,
      target_year: target.targetYear,
      progress: targetProgress({
        baseline: Number(target.baselineValue),
        current: currentConsumption,
        target: Number(target.targetValue),
      }),
    }));
    return {
      meters: {
        total: meters.length,
        active: meters.filter((meter) => meter.status === 'active').length,
        renewable: meters.filter((meter) => meter.isRenewable).length,
      },
      readings: readings.length,
      current_period: currentPeriod,
      current_consumption: currentConsumption,
      total_consumption: totalConsumption,
      total_cost: totalCost,
      average_cost_per_unit: costPerUnit(totalCost, totalConsumption),
      emissions: totals,
      renewable_share_pct: renewableShare(renewableConsumption, totalConsumption),
      carbon_intensity: intensity(totals.total, activityDenominator),
      energy_mix: mix,
      targets: targetViews,
    };
  }

  async listEvents(organizationId: string, meterId?: string) {
    const qb = this.events
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId });
    if (meterId) qb.andWhere('e.meter_id = :meterId', { meterId });
    return qb.orderBy('e.created_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async exportReadingsCsv(organizationId: string, meterId?: string) {
    const qb = this.readings
      .createQueryBuilder('r')
      .where('r.organization_id = :organizationId', { organizationId });
    if (meterId) qb.andWhere('r.meter_id = :meterId', { meterId });
    const rows = await qb.orderBy('r.period', 'ASC').take(MAX_ROWS).getMany();
    const lines = [
      ['Meter', 'Period', 'Consumption', 'Cost', 'Emission factor', 'Scope', 'Emissions', 'Source'],
      ...rows.map((row) => [
        row.meterId,
        row.period,
        Number(row.consumption),
        Number(row.cost),
        Number(row.emissionFactor),
        row.scope,
        emission(Number(row.consumption), Number(row.emissionFactor)),
        row.source,
      ]),
    ];
    return {
      filename: 'energy-readings.csv',
      mime_type: 'text/csv',
      content: lines.map((line) => line.join(',')).join('\n'),
    };
  }
}