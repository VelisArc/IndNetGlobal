import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThan } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { EnterpriseIntegrationBusService } from '../enterprise-integration-bus/enterprise-integration-bus.service';
import { CarbonEmission, CarbonScope, EmissionCategory } from './entities/carbon-emission.entity';
import { EmissionFactor } from './entities/emission-factor.entity';
import { Scope3SupplierEmission } from './entities/scope3-supplier-emission.entity';
import { ScienceBasedTarget, SBTiStatus, TargetType } from './entities/science-based-target.entity';
import { ReductionPathway } from './entities/reduction-pathway.entity';
import { OffsetProject, OffsetStatus, OffsetRegistry } from './entities/offset-project.entity';
import { parsePagination } from '../utils/validation.util';

/**
 * Carbon Accounting & Science-Based Targets.
 *
 * Tracks greenhouse gas emissions across Scope 1 (direct), Scope 2 (indirect
 * energy) and Scope 3 (value chain), estimates Scope 3 from procurement spend
 * per supplier, manages Science-Based Targets (SBTi-aligned), computes
 * reduction pathways and tracks carbon offset retirements.
 *
 * Capabilities:
 *  - Emission recording with activity data x emission factor
 *  - Emission factor library
 *  - Scope 3 supplier-level estimation from spend
 *  - SBTi target setting and validation tracking
 *  - Yearly reduction pathway (projected vs actual)
 *  - Offset project and retirement tracking
 *  - Carbon dashboard metrics
 */
@Injectable()
export class CarbonScienceTargetsService {
  private readonly logger = new Logger(CarbonScienceTargetsService.name);

  constructor(
    @InjectRepository(CarbonEmission)
    private readonly emissionRepository: Repository<CarbonEmission>,
    @InjectRepository(EmissionFactor)
    private readonly factorRepository: Repository<EmissionFactor>,
    @InjectRepository(Scope3SupplierEmission)
    private readonly scope3Repository: Repository<Scope3SupplierEmission>,
    @InjectRepository(ScienceBasedTarget)
    private readonly targetRepository: Repository<ScienceBasedTarget>,
    @InjectRepository(ReductionPathway)
    private readonly pathwayRepository: Repository<ReductionPathway>,
    @InjectRepository(OffsetProject)
    private readonly offsetRepository: Repository<OffsetProject>,
    private readonly auditService: AuditService,
    private readonly bus: EnterpriseIntegrationBusService,
  ) {}

  /* ------------------------------------------------------------- Emissions */

  async recordEmission(params: {
    organization_id: string;
    scope: CarbonScope;
    category: string;
    source?: string;
    source_entity_id?: string;
    source_entity_type?: string;
    activity_data: number;
    activity_unit?: string;
    emission_factor_id?: string;
    emission_value_tco2e?: number;
    period_start: Date;
    period_end: Date;
    methodology?: string;
    data_source?: string;
    metadata?: Record<string, any>;
    actor_user_id?: string;
  }): Promise<CarbonEmission> {
    const {
      organization_id,
      scope,
      category,
      source,
      source_entity_id,
      source_entity_type,
      activity_data,
      activity_unit,
      emission_factor_id,
      emission_value_tco2e,
      period_start,
      period_end,
      methodology,
      data_source,
      metadata,
      actor_user_id,
    } = params;

    if (new Date(period_end).getTime() < new Date(period_start).getTime()) {
      throw new BadRequestException('period_end must be on or after period_start');
    }

    const created = this.emissionRepository.create({
      organization_id,
      scope,
      category: category as EmissionCategory,
      source: source || null,
      source_entity_id: source_entity_id || null,
      source_entity_type: source_entity_type || null,
      activity_data,
      activity_unit: activity_unit || null,
      emission_factor_id: emission_factor_id || null,
      emission_value_tco2e: emission_value_tco2e || 0,
      unit: 'tCO2e',
      period_start: new Date(period_start),
      period_end: new Date(period_end),
      methodology: methodology || null,
      data_source: data_source || null,
      metadata: metadata || {},
    });
    const saved = await this.emissionRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'carbon.emission.record',
      resource_type: 'carbon_emission',
      resource_id: saved.id,
      metadata: { scope, category, emission_value_tco2e: saved.emission_value_tco2e },
    });

    void this.bus.publish({
      organization_id,
      topic: 'carbon.emission.recorded',
      payload: {
        emission_id: saved.id,
        scope,
        category,
        emission_value_tco2e: saved.emission_value_tco2e,
        period_start,
        period_end,
      },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }

  async listEmissions(params: {
    organization_id: string;
    scope?: CarbonScope;
    category?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: CarbonEmission[]; total: number }> {
    const { organization_id, scope, category, page = 1, limit = 50 } = params;
    const where: Record<string, any> = { organization_id };
    if (scope) where.scope = scope;
    if (category) where.category = category;

    const [items, total] = await this.emissionRepository.findAndCount({
      where,
      order: { period_end: 'DESC', created_at: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  /* ------------------------------------------------------------- Emission factors */

  async listFactors(organization_id: string): Promise<EmissionFactor[]> {
    return this.factorRepository.find({
      where: { organization_id },
      order: { category: 'ASC', name: 'ASC' },
    });
  }

  async createFactor(params: {
    organization_id: string;
    name: string;
    category: string;
    factor_value: number;
    unit?: string;
    source?: string;
    region?: string;
    year?: number;
    actor_user_id?: string;
  }): Promise<EmissionFactor> {
    const created = this.factorRepository.create({
      organization_id: params.organization_id,
      name: params.name,
      category: params.category,
      factor_value: params.factor_value,
      unit: params.unit || 'tCO2e_per_unit',
      source: params.source || null,
      region: params.region || null,
      year: params.year || null,
      is_active: true,
      metadata: {},
    });
    const saved = await this.factorRepository.save(created);
    await this.auditService.log({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: 'carbon.factor.create',
      resource_type: 'carbon_emission_factor',
      resource_id: saved.id,
    });
    return saved;
  }

  /* ------------------------------------------------------------- Scope 3 from spend */

  async estimateScope3FromSpend(params: {
    organization_id: string;
    supplier_id: string;
    supplier_name?: string;
    spend_amount: number;
    currency?: string;
    category?: string;
    period_start: Date;
    period_end: Date;
    emission_factor_id?: string;
    actor_user_id?: string;
  }): Promise<Scope3SupplierEmission> {
    const {
      organization_id,
      supplier_id,
      supplier_name,
      spend_amount,
      currency = 'INR',
      category = 'purchased_goods_services',
      period_start,
      period_end,
      emission_factor_id,
      actor_user_id,
    } = params;

    // Default factor: ~0.5 kg CO2e per INR spent (illustrative; replace with
    // EEIO factors in production). Stored so it can be audited.
    const defaultFactor = 0.0005;
    const emission = (spend_amount * defaultFactor) / 1000;

    const created = this.scope3Repository.create({
      organization_id,
      supplier_id,
      supplier_name: supplier_name || null,
      category,
      spend_amount,
      currency,
      emission_factor_id: emission_factor_id || null,
      emission_value_tco2e: Math.round(emission * 10000) / 10000,
      period_start: new Date(period_start),
      period_end: new Date(period_end),
      estimation_method: 'spend_based_eeio_default',
    });
    const saved = await this.scope3Repository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'carbon.scope3.estimate',
      resource_type: 'carbon_scope3_supplier_emission',
      resource_id: saved.id,
      metadata: { supplier_id, spend_amount, emission_value_tco2e: saved.emission_value_tco2e },
    });

    void this.bus.publish({
      organization_id,
      topic: 'carbon.scope3.estimated',
      payload: {
        supplier_id,
        supplier_name,
        spend_amount,
        emission_value_tco2e: saved.emission_value_tco2e,
        period_start,
        period_end,
      },
      message_type: 'integration_event',
      actor_user_id,
    });

    return saved;
  }

  async listScope3(params: {
    organization_id: string;
    supplier_id?: string;
    category?: string;
    page?: number;
    limit?: number;
  }): Promise<{ items: Scope3SupplierEmission[]; total: number }> {
    const { organization_id, supplier_id, category, page = 1, limit = 50 } = params;
    const where: Record<string, any> = { organization_id };
    if (supplier_id) where.supplier_id = supplier_id;
    if (category) where.category = category;

    const [items, total] = await this.scope3Repository.findAndCount({
      where,
      order: { period_end: 'DESC', emission_value_tco2e: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  /* ------------------------------------------------------------- SBTi targets */

  async listTargets(organization_id: string): Promise<ScienceBasedTarget[]> {
    return this.targetRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async createTarget(params: {
    organization_id: string;
    target_name: string;
    target_type?: string;
    scope: string;
    base_year: number;
    target_year: number;
    base_year_emission_tco2e: number;
    reduction_percent: number;
    status?: SBTiStatus;
    actor_user_id?: string;
  }): Promise<ScienceBasedTarget> {
    const {
      organization_id,
      target_name,
      target_type = 'absolute',
      scope,
      base_year,
      target_year,
      base_year_emission_tco2e,
      reduction_percent,
      status = 'committed',
      actor_user_id,
    } = params;

    if (target_year <= base_year) {
      throw new BadRequestException('target_year must be after base_year');
    }

    const targetYearEmission = Math.round(
      base_year_emission_tco2e * (1 - reduction_percent / 100) * 100
    ) / 100;

    const created = this.targetRepository.create({
      organization_id,
      target_name,
      target_type: target_type as TargetType,
      scope,
      base_year,
      target_year,
      base_year_emission_tco2e,
      target_year_emission_tco2e: targetYearEmission,
      reduction_percent,
      status,
    });
    const saved = await this.targetRepository.save(created);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'carbon.target.create',
      resource_type: 'carbon_science_based_target',
      resource_id: saved.id,
      metadata: { target_name, scope, base_year, target_year, reduction_percent },
    });

    // Seed a reduction pathway for each year from base to target.
    await this.buildPathway(saved, organization_id, actor_user_id);

    return saved;
  }

  private async buildPathway(
    target: ScienceBasedTarget,
    organization_id: string,
    actor_user_id?: string,
  ): Promise<void> {
    const yearlyReduction = target.reduction_percent / (target.target_year - target.base_year);
    const pathways: ReductionPathway[] = [];

    for (let year = target.base_year; year <= target.target_year; year++) {
      const yearsElapsed = year - target.base_year;
      const projected = Math.round(
        target.base_year_emission_tco2e *
          (1 - (yearlyReduction * yearsElapsed) / 100) *
          100
      ) / 100;

      pathways.push(
        this.pathwayRepository.create({
          organization_id,
          target_id: target.id,
          year,
          projected_emission_tco2e: projected,
          actual_emission_tco2e: 0,
          variance_percent: 0,
          on_track: 'not_started',
          initiatives: [],
        }),
      );
    }

    await this.pathwayRepository.save(pathways);
  }

  async updatePathwayActuals(params: {
    organization_id: string;
    target_id: string;
    year: number;
    actual_emission_tco2e: number;
    actor_user_id?: string;
  }): Promise<ReductionPathway> {
    const { organization_id, target_id, year, actual_emission_tco2e, actor_user_id } = params;

    const pathway = await this.pathwayRepository.findOne({
      where: { organization_id, target_id, year },
    });
    if (!pathway) throw new NotFoundException('Pathway entry not found');

    pathway.actual_emission_tco2e = actual_emission_tco2e;
    pathway.variance_percent = Math.round(
      ((actual_emission_tco2e - pathway.projected_emission_tco2e) /
        pathway.projected_emission_tco2e) *
        100 * 100
    ) / 100;
    pathway.on_track =
      pathway.variance_percent <= 5 ? 'on_track' : pathway.variance_percent <= 20 ? 'at_risk' : 'off_track';

    const saved = await this.pathwayRepository.save(pathway);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'carbon.pathway.update_actuals',
      resource_type: 'carbon_reduction_pathway',
      resource_id: saved.id,
      metadata: { year, actual_emission_tco2e, variance_percent: saved.variance_percent },
    });

    return saved;
  }

  async listPathways(params: {
    organization_id: string;
    target_id: string;
  }): Promise<ReductionPathway[]> {
    return this.pathwayRepository.find({
      where: { organization_id: params.organization_id, target_id: params.target_id },
      order: { year: 'ASC' },
    });
  }

  /* ------------------------------------------------------------- Offsets */

  async listOffsets(organization_id: string): Promise<OffsetProject[]> {
    return this.offsetRepository.find({
      where: { organization_id },
      order: { created_at: 'DESC' },
    });
  }

  async createOffset(params: {
    organization_id: string;
    project_name: string;
    registry?: string;
    project_id?: string;
    vintage_year: number;
    volume_tco2e: number;
    price_per_tco2e?: number;
    location?: string;
    methodology?: string;
    actor_user_id?: string;
  }): Promise<OffsetProject> {
    const created = this.offsetRepository.create({
      organization_id: params.organization_id,
      project_name: params.project_name,
      registry: (params.registry || 'verra') as OffsetRegistry,
      project_id: params.project_id || null,
      vintage_year: params.vintage_year,
      volume_tco2e: params.volume_tco2e,
      price_per_tco2e: params.price_per_tco2e || 0,
      status: 'available',
      retired_volume_tco2e: 0,
      location: params.location || null,
      methodology: params.methodology || null,
    });
    const saved = await this.offsetRepository.save(created);
    await this.auditService.log({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: 'carbon.offset.create',
      resource_type: 'carbon_offset_project',
      resource_id: saved.id,
    });
    return saved;
  }

  async retireOffset(params: {
    organization_id: string;
    offset_id: string;
    retire_volume_tco2e: number;
    actor_user_id: string;
  }): Promise<OffsetProject> {
    const { organization_id, offset_id, retire_volume_tco2e, actor_user_id } = params;

    const offset = await this.offsetRepository.findOne({ where: { id: offset_id, organization_id } });
    if (!offset) throw new NotFoundException('Offset project not found');
    if (offset.status !== 'available') throw new BadRequestException('Offset project not available');

    const available = offset.volume_tco2e - offset.retired_volume_tco2e;
    if (retire_volume_tco2e > available) {
      throw new BadRequestException(`Only ${available} tCO2e available to retire`);
    }

    offset.retired_volume_tco2e = Number((offset.retired_volume_tco2e + retire_volume_tco2e).toFixed(2));
    if (offset.retired_volume_tco2e >= offset.volume_tco2e) offset.status = 'retired';
    const saved = await this.offsetRepository.save(offset);

    await this.auditService.log({
      organization_id,
      actor_user_id,
      action: 'carbon.offset.retire',
      resource_type: 'carbon_offset_project',
      resource_id: saved.id,
      metadata: { retire_volume_tco2e },
    });

    return saved;
  }

  /* ------------------------------------------------------------- Metrics */

  async getMetrics(organization_id: string): Promise<{
    scope1_tco2e: number;
    scope2_tco2e: number;
    scope3_tco2e: number;
    total_tco2e: number;
    by_scope: Record<string, number>;
    by_category: Record<string, number>;
    active_targets: number;
    retired_offsets_tco2e: number;
    net_emissions_tco2e: number;
  }> {
    const emissions = await this.emissionRepository.find({ where: { organization_id } });
    const byScope: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    let scope1 = 0;
    let scope2 = 0;
    let scope3 = 0;

    for (const e of emissions) {
      const v = Number(e.emission_value_tco2e || 0);
      byScope[e.scope] = (byScope[e.scope] || 0) + v;
      byCategory[e.category] = (byCategory[e.category] || 0) + v;
      if (e.scope === 'scope_1') scope1 += v;
      if (e.scope === 'scope_2') scope2 += v;
      if (e.scope === 'scope_3') scope3 += v;
    }

    const total = scope1 + scope2 + scope3;

    const targets = await this.targetRepository.find({ where: { organization_id } });
    const activeTargets = targets.filter((t) => t.status !== 'expired').length;

    const offsets = await this.offsetRepository.find({ where: { organization_id } });
    const retiredOffsets = offsets.reduce(
      (s, o) => s + Number(o.retired_volume_tco2e || 0),
      0,
    );

    return {
      scope1_tco2e: Math.round(scope1 * 100) / 100,
      scope2_tco2e: Math.round(scope2 * 100) / 100,
      scope3_tco2e: Math.round(scope3 * 100) / 100,
      total_tco2e: Math.round(total * 100) / 100,
      by_scope: byScope,
      by_category: byCategory,
      active_targets: activeTargets,
      retired_offsets_tco2e: Math.round(retiredOffsets * 100) / 100,
      net_emissions_tco2e: Math.round((total - retiredOffsets) * 100) / 100,
    };
  }
}
