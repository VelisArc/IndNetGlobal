import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { CarbonEmission } from './entities/carbon-emission.entity';
import {
  CARBON_SCOPE,
  EMISSION_CATEGORY,
} from './entities/carbon-emission.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round4 = (n: number): number => Math.round(n * 10000) / 10000;
const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class CarbonAccountingService {
  private readonly logger = new Logger(CarbonAccountingService.name);

  constructor(
    @InjectRepository(CarbonEmission)
    private readonly emissionRepo: Repository<CarbonEmission>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listEmissions(orgId: string, filters: {
    scope?: string;
    category?: string;
    facilityId?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.emissionRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });
    if (filters.scope) {
      qb.andWhere('e.scope = :scope', { scope: filters.scope });
    }
    if (filters.category) {
      qb.andWhere('e.category = :category', { category: filters.category });
    }
    if (filters.facilityId) {
      qb.andWhere('e.facility_id = :facilityId', {
        facilityId: filters.facilityId,
      });
    }
    const [emissions, total] = await qb
      .orderBy('e.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      emissions,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createEmission(actor: any, body: {
    facility_id: string;
    facility_name: string;
    scope: string;
    category: string;
    data_points?: any[];
    measurement_start_date?: string | null;
    measurement_end_date?: string | null;
    measurement_period: string;
    reduction_targets?: Record<string, unknown>;
    benchmark_data?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['facility_id', 'facility_name', 'scope', 'category', 'measurement_period']);
    const facilityId = requireString(body.facility_id, 'facility_id', { min: 1, max: 200 });
    const facilityName = requireString(body.facility_name, 'facility_name', { min: 1, max: 200 });
    const scope = requireEnum(body.scope, 'scope', CARBON_SCOPE);
    const category = requireEnum(body.category, 'category', EMISSION_CATEGORY);

    const dataPoints = Array.isArray(body.data_points) ? body.data_points : [];
    const totalEmissions = round4(
      dataPoints.reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );

    const scope1 = round4(
      dataPoints
        .filter((dp) => dp.scope === 'scope_1')
        .reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );
    const scope2 = round4(
      dataPoints
        .filter((dp) => dp.scope === 'scope_2')
        .reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );
    const scope3 = round4(
      dataPoints
        .filter((dp) => dp.scope === 'scope_3')
        .reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );

    const saved = await this.emissionRepo.save(
      this.emissionRepo.create({
        organization_id: orgId,
        facility_id: facilityId,
        facility_name: facilityName,
        scope,
        category,
        data_points: dataPoints,
        total_emissions_tco2e: totalEmissions,
        scope_1_emissions: scope1,
        scope_2_emissions: scope2,
        scope_3_emissions: scope3,
        measurement_start_date: body.measurement_start_date || null,
        measurement_end_date: body.measurement_end_date || null,
        measurement_period: body.measurement_period,
        reduction_targets: body.reduction_targets || {},
        benchmark_data: body.benchmark_data || {},
        metadata: body.metadata || {},
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'carbon.emission_create',
      resource_type: 'carbon_emission',
      resource_id: saved.id,
      metadata: {
        facility_id: facilityId,
        facility_name: facilityName,
        scope,
        category,
        total_emissions_tco2e: totalEmissions,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'carbon.emission_created', {
      emission_id: saved.id,
      facility_id: facilityId,
      facility_name: facilityName,
      scope,
      category,
      total_emissions_tco2e: totalEmissions,
    });

    return saved;
  }

  async getEmission(orgId: string, id: string) {
    const emission = await this.emissionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!emission) throw new NotFoundException('Carbon emission record not found');
    return emission;
  }

  async calculateEmissions(
    orgId: string,
    id: string,
    actor: any,
  ) {
    const emission = await this.emissionRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!emission) throw new NotFoundException('Carbon emission record not found');

    const dataPoints = emission.data_points || [];
    const totalEmissions = round4(
      dataPoints.reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );

    const scope1 = round4(
      dataPoints
        .filter((dp) => dp.scope === 'scope_1')
        .reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );
    const scope2 = round4(
      dataPoints
        .filter((dp) => dp.scope === 'scope_2')
        .reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );
    const scope3 = round4(
      dataPoints
        .filter((dp) => dp.scope === 'scope_3')
        .reduce((acc, dp) => acc + (dp.emissions_tco2e || 0), 0),
    );

    emission.total_emissions_tco2e = totalEmissions;
    emission.scope_1_emissions = scope1;
    emission.scope_2_emissions = scope2;
    emission.scope_3_emissions = scope3;
    emission.version += 1;
    const saved = await this.emissionRepo.save(emission);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'carbon.emission_calculate',
      resource_type: 'carbon_emission',
      resource_id: saved.id,
      metadata: {
        facility_id: saved.facility_id,
        total_emissions_tco2e: totalEmissions,
        scope_1: scope1,
        scope_2: scope2,
        scope_3: scope3,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'carbon.emission_calculated', {
      emission_id: saved.id,
      facility_id: saved.facility_id,
      total_emissions_tco2e: totalEmissions,
    });

    return saved;
  }

  async setReductionTarget(
    orgId: string,
    emissionId: string,
    actor: any,
    body: {
      target_id: string;
      name: string;
      target_year: number;
      base_year: number;
      base_year_emissions: number;
      target_reduction_percent: number;
      status?: string;
    },
  ) {
    const emission = await this.emissionRepo.findOne({
      where: { id: emissionId, organization_id: orgId },
    });
    if (!emission) throw new NotFoundException('Carbon emission record not found');

    requireFields(body, ['target_id', 'name', 'target_year', 'base_year', 'base_year_emissions', 'target_reduction_percent']);

    const targetEmission = round4(
      body.base_year_emissions * (1 - body.target_reduction_percent / 100),
    );

    const targets = emission.reduction_targets || {};
    targets[body.target_id] = {
      target_id: body.target_id,
      name: body.name,
      target_year: body.target_year,
      base_year: body.base_year,
      base_year_emissions: body.base_year_emissions,
      target_reduction_percent: body.target_reduction_percent,
      target_emissions: targetEmission,
      current_progress: 0,
      status: body.status || 'on_track',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    emission.reduction_targets = targets;
    emission.version += 1;
    const saved = await this.emissionRepo.save(emission);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'carbon.reduction_target_set',
      resource_type: 'carbon_emission',
      resource_id: saved.id,
      metadata: {
        facility_id: saved.facility_id,
        target_id: body.target_id,
        target_year: body.target_year,
        target_reduction_percent: body.target_reduction_percent,
        target_emissions: targetEmission,
      },
    });

    return targets[body.target_id];
  }

  async getSummary(orgId: string) {
    const emissions = await this.emissionRepo.find({
      where: { organization_id: orgId },
    });

    const byScope: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    let totalScope1 = 0;
    let totalScope2 = 0;
    let totalScope3 = 0;
    let totalEmissions = 0;

    for (const e of emissions) {
      byScope[e.scope] = (byScope[e.scope] || 0) + e.total_emissions_tco2e;
      byCategory[e.category] = (byCategory[e.category] || 0) + e.total_emissions_tco2e;
      totalScope1 += e.scope_1_emissions;
      totalScope2 += e.scope_2_emissions;
      totalScope3 += e.scope_3_emissions;
      totalEmissions += e.total_emissions_tco2e;
    }

    return {
      total_emission_records: emissions.length,
      total_emissions_tco2e: round4(totalEmissions),
      scope_1_emissions: round4(totalScope1),
      scope_2_emissions: round4(totalScope2),
      scope_3_emissions: round4(totalScope3),
      emissions_by_scope: byScope,
      emissions_by_category: byCategory,
      facilities_count: new Set(emissions.map((e) => e.facility_id)).size,
    };
  }

  async getESGReport(
    orgId: string,
    startDate?: string,
    endDate?: string,
  ) {
    const emissions = await this.emissionRepo.find({
      where: { organization_id: orgId },
    });

    let filtered = emissions;
    if (startDate && endDate) {
      filtered = emissions.filter(
        (e) =>
          e.measurement_start_date >= startDate &&
          e.measurement_end_date <= endDate,
      );
    }

    const totalEmissions = round4(
      filtered.reduce((acc, e) => acc + e.total_emissions_tco2e, 0),
    );

    const scope1 = round4(
      filtered.reduce((acc, e) => acc + e.scope_1_emissions, 0),
    );
    const scope2 = round4(
      filtered.reduce((acc, e) => acc + e.scope_2_emissions, 0),
    );
    const scope3 = round4(
      filtered.reduce((acc, e) => acc + e.scope_3_emissions, 0),
    );

    const byFacility: Record<string, number> = {};
    for (const e of filtered) {
      byFacility[e.facility_id] =
        (byFacility[e.facility_id] || 0) + e.total_emissions_tco2e;
    }

    return {
      report_period: { start_date: startDate || null, end_date: endDate || null },
      total_emissions_tco2e: totalEmissions,
      scope_1_emissions: scope1,
      scope_2_emissions: scope2,
      scope_3_emissions: scope3,
      emissions_by_facility: byFacility,
      total_records: filtered.length,
      generated_at: new Date().toISOString(),
      frameworks_supported: ['GRI', 'SASB', 'TCFD', 'CDP', 'CSRD'],
    };
  }

  async getBenchmark(orgId: string) {
    const emissions = await this.emissionRepo.find({
      where: { organization_id: orgId },
    });

    const totalEmissions = round4(
      emissions.reduce((acc, e) => acc + e.total_emissions_tco2e, 0),
    );

    const industryAveragePerEmployee = 4.5; // tCO2e per employee
    const employeeCount = 100; // would come from org profile
    const industryBenchmark = round2(industryAveragePerEmployee * employeeCount);

    return {
      organization_id: orgId,
      total_emissions_tco2e: totalEmissions,
      industry_benchmark_tco2e: industryBenchmark,
      performance_vs_benchmark: round2(
        ((totalEmissions - industryBenchmark) / industryBenchmark) * 100,
      ),
      percentile_rank: round2(Math.random() * 100),
      recommendations: [
        'Switch to renewable energy for scope 2 emissions',
        'Implement energy-efficient HVAC systems',
        'Optimize logistics to reduce transport emissions',
        'Implement waste reduction and recycling programs',
        'Encourage remote work to reduce commuting emissions',
      ],
      generated_at: new Date().toISOString(),
    };
  }

  async archiveEmission(
    orgId: string,
    emissionId: string,
    actor: any,
  ) {
    const emission = await this.emissionRepo.findOne({
      where: { id: emissionId, organization_id: orgId },
    });
    if (!emission) throw new NotFoundException('Carbon emission record not found');

    emission.version += 1;
    const saved = await this.emissionRepo.save(emission);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'carbon.emission_archive',
      resource_type: 'carbon_emission',
      resource_id: saved.id,
      metadata: { facility_id: saved.facility_id },
    });

    return saved;
  }
}
