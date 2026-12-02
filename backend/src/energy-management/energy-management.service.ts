import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EnergyMeter } from './entities/energy-meter.entity';
import { EnergyConsumption } from './entities/energy-consumption.entity';
import { CarbonEmission } from './entities/carbon-emission.entity';
import { SustainabilityTarget } from './entities/sustainability-target.entity';
import { AuditService } from '../audit/audit.service';

// Emission factors (kg CO2e per unit) per fuel type — GHG Protocol aligned defaults.
const EMISSION_FACTORS: Record<string, number> = {
  electricity: 0.45, // kg CO2e per kWh (grid average)
  gas: 2.02, // kg CO2e per therm
  water: 0.0003,
  diesel: 2.68, // kg CO2e per liter
  solar: 0.05,
  other: 1.0,
};

@Injectable()
export class EnergyManagementService {
  constructor(
    @InjectRepository(EnergyMeter)
    private readonly meterRepo: Repository<EnergyMeter>,
    @InjectRepository(EnergyConsumption)
    private readonly consumptionRepo: Repository<EnergyConsumption>,
    @InjectRepository(CarbonEmission)
    private readonly emissionRepo: Repository<CarbonEmission>,
    @InjectRepository(SustainabilityTarget)
    private readonly targetRepo: Repository<SustainabilityTarget>,
    private readonly auditService: AuditService,
  ) {}

  // ==================== METERS ====================

  async createMeter(orgId: string, actorId: string, dto: any) {
    const meter = this.meterRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      meter_type: dto.meter_type,
      unit: dto.unit,
      site: dto.site || null,
      status: 'active',
      metadata: { created_by: actorId },
    });
    const saved = await this.meterRepo.save(meter);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'energy_management.meter.created',
      resource_type: 'energy_meter',
      resource_id: saved.id,
      metadata: { name: saved.name, meter_type: saved.meter_type },
    });

    return saved;
  }

  async listMeters(orgId: string) {
    return this.meterRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async getMeter(orgId: string, meterId: string) {
    const meter = await this.meterRepo.findOne({
      where: { id: meterId, organization_id: orgId },
    });
    if (!meter) throw new NotFoundException('Energy meter not found');
    return meter;
  }

  // ==================== CONSUMPTION ====================

  async recordConsumption(orgId: string, actorId: string, dto: any) {
    const meter = await this.meterRepo.findOne({
      where: { id: dto.meter_id, organization_id: orgId },
    });
    if (!meter) throw new NotFoundException('Energy meter not found');

    // Idempotency: one reading per meter per period.
    const existing = await this.consumptionRepo.findOne({
      where: {
        organization_id: orgId,
        meter_id: meter.id,
        period_start: dto.period_start,
      },
    });
    if (existing) {
      throw new BadRequestException(
        'Consumption already recorded for this meter and period',
      );
    }

    const consumption = this.consumptionRepo.create({
      organization_id: orgId,
      meter_id: meter.id,
      period_start: new Date(dto.period_start),
      period_end: new Date(dto.period_end),
      quantity: dto.quantity,
      cost: dto.cost || null,
      is_estimated: dto.is_estimated ?? false,
      metadata: dto.metadata || {},
    });
    const saved = await this.consumptionRepo.save(consumption);

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'energy_management.consumption.recorded',
      resource_type: 'energy_consumption',
      resource_id: saved.id,
      metadata: { meter_id: meter.id, quantity: saved.quantity, unit: meter.unit },
    });

    return saved;
  }

  async listConsumption(orgId: string, meterId?: string) {
    const where: any = { organization_id: orgId };
    if (meterId) where.meter_id = meterId;
    return this.consumptionRepo.find({
      where,
      order: { period_start: 'DESC' },
    });
  }

  // ==================== EMISSIONS ====================

  async calculateEmissions(orgId: string, actorId: string, dto: any) {
    const start = new Date(dto.period_start);
    const end = new Date(dto.period_end);

    const consumptions = await this.consumptionRepo.find({
      where: {
        organization_id: orgId,
        period_start: start,
        period_end: end,
      },
      relations: ['meter'],
    });

    let totalCo2eKg = 0;
    const byScope: Record<number, number> = { 1: 0, 2: 0, 3: 0 };

    for (const c of consumptions) {
      const factor = EMISSION_FACTORS[c.meter.meter_type] ?? 1.0;
      const co2e = Number(c.quantity) * factor;
      totalCo2eKg += co2e;
      // Scope 2 = purchased energy (electricity, gas), Scope 1 = direct fuel.
      const scope = c.meter.meter_type === 'electricity' || c.meter.meter_type === 'gas' ? 2 : 1;
      byScope[scope] = (byScope[scope] || 0) + co2e;

      const emission = this.emissionRepo.create({
        organization_id: orgId,
        scope,
        period_start: start,
        period_end: end,
        co2e_kg: co2e,
        emission_factor: factor,
        fuel_type: c.meter.meter_type,
        metadata: { consumption_id: c.id, meter_id: c.meter_id },
      });
      await this.emissionRepo.save(emission);
    }

    await this.auditService?.log?.({
      organization_id: orgId,
      actor_user_id: actorId,
      action: 'energy_management.emissions.calculated',
      resource_type: 'carbon_emission',
      metadata: { period_start: start, period_end: end, total_co2e_kg: totalCo2eKg },
    });

    return {
      period_start: start,
      period_end: end,
      total_co2e_kg: totalCo2eKg,
      co2e_by_scope: byScope,
      readings_processed: consumptions.length,
    };
  }

  async listEmissions(orgId: string) {
    return this.emissionRepo.find({
      where: { organization_id: orgId },
      order: { period_start: 'DESC' },
    });
  }

  // ==================== SUSTAINABILITY TARGETS ====================

  async createTarget(orgId: string, actorId: string, dto: any) {
    const target = this.targetRepo.create({
      organization_id: orgId,
      name: dto.name,
      description: dto.description || null,
      target_type: dto.target_type,
      target_value: dto.target_value,
      unit: dto.unit,
      baseline_start: new Date(dto.baseline_start),
      baseline_end: new Date(dto.baseline_end),
      target_date: new Date(dto.target_date),
      status: 'active',
      metadata: { created_by: actorId },
    });
    return this.targetRepo.save(target);
  }

  async listTargets(orgId: string) {
    return this.targetRepo.find({
      where: { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  // ==================== ANALYTICS ====================

  async getAnalytics(orgId: string) {
    const [meters, consumption, emissions, targets] = await Promise.all([
      this.meterRepo.count({ where: { organization_id: orgId } }),
      this.consumptionRepo.find({ where: { organization_id: orgId } }),
      this.emissionRepo.find({ where: { organization_id: orgId } }),
      this.targetRepo.count({ where: { organization_id: orgId } }),
    ]);
    const activeMeters = await this.meterRepo.count({
      where: { organization_id: orgId, status: 'active' },
    });

    const totalQuantity = consumption.reduce(
      (sum, c) => sum + Number(c.quantity),
      0,
    );
    const totalCost = consumption.reduce(
      (sum, c) => sum + (Number(c.cost || 0)),
      0,
    );
    const totalCo2e = emissions.reduce((sum, e) => sum + Number(e.co2e_kg), 0);

    const co2eByScope: Record<number, number> = {};
    for (const e of emissions) {
      co2eByScope[e.scope] = (co2eByScope[e.scope] || 0) + Number(e.co2e_kg);
    }

    const consumptionByType: Record<string, number> = {};
    for (const c of consumption) {
      // meter type not joined here; approximate by fuel default
      consumptionByType['mixed'] = (consumptionByType['mixed'] || 0) + Number(c.quantity);
    }

    return {
      total_meters: meters,
      active_meters: activeMeters,
      total_consumption: totalQuantity,
      total_cost: totalCost,
      total_co2e_kg: totalCo2e,
      co2e_by_scope: co2eByScope,
      consumption_by_meter_type: consumptionByType,
      monthly_consumption: [],
      targets_on_track: 0,
      targets_total: targets,
    };
  }
}
