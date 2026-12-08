import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  WaterWithdrawal,
  WATER_QUALITY,
  WATER_SOURCE,
  ReplenishmentProject,
} from './entities/water-withdrawal.entity';
import {
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 10000) / 10000;

@Injectable()
export class WaterStewardshipService {
  private readonly logger = new Logger(WaterStewardshipService.name);

  constructor(
    @InjectRepository(WaterWithdrawal)
    private readonly repo: Repository<WaterWithdrawal>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async list(
    orgId: string,
    filters: {
      sourceType?: string;
      facilityName?: string;
      period?: string;
      includeArchived?: boolean;
      page: number;
      limit: number;
    },
  ) {
    const qb = this.repo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId });
    if (!filters.includeArchived) qb.andWhere('w.archived = :arch', { arch: false });
    if (filters.sourceType)
      qb.andWhere('w.source_type = :source', { source: filters.sourceType });
    if (filters.facilityName)
      qb.andWhere('LOWER(w.facility_name) LIKE :facility', {
        facility: `%${filters.facilityName.toLowerCase()}%`,
      });
    if (filters.period) qb.andWhere('w.period = :period', { period: filters.period });
    const [records, total] = await qb
      .orderBy('w.period', 'DESC')
      .addOrderBy('w.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      records,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  private computeDerived(record: WaterWithdrawal) {
    const withdrawal = Number(record.withdrawal_m3);
    const discharge = Number(record.discharge_m3);
    const recycled = Number(record.recycled_m3);
    record.consumption_m3 = round2(Math.max(0, withdrawal - discharge));
    record.recycling_rate_pct =
      withdrawal > 0 ? round2((recycled / withdrawal) * 100) : 0;
    record.scarcity_weighted_m3 = round4(
      withdrawal * Number(record.water_stress_index || 0),
    );
    record.total_cost = round2(withdrawal * Number(record.cost_per_m3 || 0));
  }

  async create(
    actor: any,
    body: {
      facility_name: string;
      source_type: string;
      quality?: string;
      period: string;
      withdrawal_m3: number;
      discharge_m3?: number;
      recycled_m3?: number;
      water_stress_index?: number;
      cost_per_m3?: number;
      notes?: string;
    },
  ) {
    const orgId = actor.organization_id;
    requireFields(body, ['facility_name', 'source_type', 'period', 'withdrawal_m3']);
    if (!/^\d{4}-Q[1-4]$|^\d{4}-\d{2}$/.test(body.period)) {
      throw new BadRequestException('period must look like "2026-Q1" or "2026-03"');
    }
    const sourceType = requireEnum(body.source_type, 'source_type', WATER_SOURCE);
    const quality = body.quality
      ? requireEnum(body.quality, 'quality', WATER_QUALITY)
      : 'non_potable';

    const record = this.repo.create({
      organization_id: orgId,
      record_number: `H2O-${body.period.replace('-', '')}-${Date.now().toString(36).toUpperCase()}`,
      facility_name: requireString(body.facility_name, 'facility_name', {
        min: 2,
        max: 160,
      })!,
      source_type: sourceType,
      quality,
      period: body.period,
      withdrawal_m3: requireNumber(body.withdrawal_m3, 'withdrawal_m3', {
        min: 0,
        required: true,
      })!,
      discharge_m3: requireNumber(body.discharge_m3 ?? 0, 'discharge_m3', { min: 0 })!,
      recycled_m3: requireNumber(body.recycled_m3 ?? 0, 'recycled_m3', { min: 0 })!,
      water_stress_index: requireNumber(
        body.water_stress_index ?? 0,
        'water_stress_index',
        { min: 0, max: 5 },
      )!,
      cost_per_m3: requireNumber(body.cost_per_m3 ?? 0, 'cost_per_m3', { min: 0 })!,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || null,
      created_by: actor.id || null,
    });
    if (record.recycled_m3 > record.withdrawal_m3) {
      throw new BadRequestException('recycled_m3 cannot exceed withdrawal_m3');
    }
    if (record.discharge_m3 > record.withdrawal_m3) {
      throw new BadRequestException('discharge_m3 cannot exceed withdrawal_m3');
    }
    this.computeDerived(record);
    const saved = await this.repo.save(record);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'water.withdrawal_create',
      resource_type: 'water_withdrawal',
      resource_id: saved.id,
      metadata: {
        facility: saved.facility_name,
        period: saved.period,
        withdrawal_m3: saved.withdrawal_m3,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'water.withdrawal_recorded', {
      record_id: saved.id,
      facility: saved.facility_name,
      period: saved.period,
    });
    return saved;
  }

  async get(orgId: string, id: string) {
    const record = await this.repo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!record) throw new NotFoundException('Water withdrawal record not found');
    return record;
  }

  async addReplenishment(
    orgId: string,
    id: string,
    actor: any,
    body: ReplenishmentProject,
  ) {
    const record = await this.get(orgId, id);
    if (record.archived) {
      throw new BadRequestException('Cannot edit an archived record');
    }
    requireFields(body as any, ['name', 'volume_m3']);
    const project: ReplenishmentProject = {
      name: requireString(body.name, 'name', { min: 2, max: 200 })!,
      volume_m3: requireNumber(body.volume_m3, 'volume_m3', {
        min: 0,
        required: true,
      })!,
      location: body.location ? String(body.location).slice(0, 200) : undefined,
      verified: Boolean(body.verified),
      completion_date: body.completion_date || null,
    };
    record.replenishment_projects = [
      ...(record.replenishment_projects || []),
      project,
    ];
    record.version += 1;
    const saved = await this.repo.save(record);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'water.replenishment_add',
      resource_type: 'water_withdrawal',
      resource_id: saved.id,
      metadata: { project: project.name, volume_m3: project.volume_m3 },
    });
    return saved;
  }

  async archive(orgId: string, id: string, actor: any) {
    const record = await this.get(orgId, id);
    record.archived = true;
    record.version += 1;
    const saved = await this.repo.save(record);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'water.withdrawal_archive',
      resource_type: 'water_withdrawal',
      resource_id: saved.id,
      metadata: {},
    });
    return saved;
  }

  async summary(orgId: string, period?: string) {
    const qb = this.repo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId })
      .andWhere('w.archived = :arch', { arch: false });
    if (period) qb.andWhere('w.period = :period', { period });
    const rows = await qb.getMany();

    const bySource: Record<string, number> = {};
    const byFacility: Record<string, number> = {};
    let totalWithdrawal = 0;
    let totalDischarge = 0;
    let totalRecycled = 0;
    let totalConsumption = 0;
    let totalCost = 0;
    let totalScarcity = 0;
    let replenished = 0;
    for (const r of rows) {
      bySource[r.source_type] =
        (bySource[r.source_type] || 0) + Number(r.withdrawal_m3);
      byFacility[r.facility_name] =
        (byFacility[r.facility_name] || 0) + Number(r.withdrawal_m3);
      totalWithdrawal += Number(r.withdrawal_m3);
      totalDischarge += Number(r.discharge_m3);
      totalRecycled += Number(r.recycled_m3);
      totalConsumption += Number(r.consumption_m3);
      totalCost += Number(r.total_cost);
      totalScarcity += Number(r.scarcity_weighted_m3);
      replenished += (r.replenishment_projects || [])
        .filter((p) => p.verified)
        .reduce((acc, p) => acc + Number(p.volume_m3 || 0), 0);
    }
    return {
      period: period || null,
      records: rows.length,
      total_withdrawal_m3: round2(totalWithdrawal),
      total_discharge_m3: round2(totalDischarge),
      total_recycled_m3: round2(totalRecycled),
      total_consumption_m3: round2(totalConsumption),
      recycling_rate_pct:
        totalWithdrawal > 0 ? round2((totalRecycled / totalWithdrawal) * 100) : 0,
      replenished_m3_verified: round2(replenished),
      replenishment_ratio_pct:
        totalWithdrawal > 0 ? round2((replenished / totalWithdrawal) * 100) : 0,
      scarcity_weighted_m3: round2(totalScarcity),
      total_cost: round2(totalCost),
      withdrawal_by_source_m3: bySource,
      withdrawal_by_facility_m3: byFacility,
      high_stress_facilities: rows
        .filter((r) => Number(r.water_stress_index) >= 3)
        .map((r) => ({
          facility: r.facility_name,
          period: r.period,
          stress_index: Number(r.water_stress_index),
          withdrawal_m3: Number(r.withdrawal_m3),
        })),
    };
  }
}
