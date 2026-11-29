import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  optionalDate,
  parsePagination,
  pickDefined,
  requireEnum,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { ASSET_CRITICALITY, ASSET_STATUSES, Asset } from './entities/asset.entity';
import {
  FREQUENCY_DAYS,
  MAINTENANCE_PLAN_TYPES,
  MaintenancePlan,
  PLAN_FREQUENCIES,
} from './entities/maintenance-plan.entity';
import {
  MaintenanceWorkOrder,
  WORK_ORDER_STATUSES,
  WORK_ORDER_TRANSITIONS,
  WORK_ORDER_TYPES,
} from './entities/maintenance-order.entity';
import { DowntimeLog } from './entities/downtime-log.entity';

export interface AssetActor {
  id: string;
  organization_id: string;
  first_name?: string;
  last_name?: string;
  email?: string;
}

const MANAGERS = new Set([
  'owner',
  'super_admin',
  'workspace_owner',
  'org_admin',
]);

function actorName(actor: AssetActor): string {
  return (
    [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
    actor?.email ||
    'Maintenance planner'
  );
}

function round2(value: number): number {
  return Number(Number(value || 0).toFixed(2));
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date : null;
}

@Injectable()
export class AssetsService {
  private readonly logger = new Logger(AssetsService.name);

  constructor(
    @InjectRepository(Asset)
    private readonly assetRepo: Repository<Asset>,
    @InjectRepository(MaintenancePlan)
    private readonly planRepo: Repository<MaintenancePlan>,
    @InjectRepository(MaintenanceWorkOrder)
    private readonly orderRepo: Repository<MaintenanceWorkOrder>,
    @InjectRepository(DowntimeLog)
    private readonly downtimeRepo: Repository<DowntimeLog>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ---------------------------------------------------------------- numbering
  private async uniqueCode(orgId: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = `AST-${randomUUID().slice(0, 8).toUpperCase()}`;
      const existing = await this.assetRepo.findOne({
        where: { organization_id: orgId, asset_code: candidate },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException('Could not allocate an asset code, retry');
  }

  private async uniqueOrderNumber(orgId: string): Promise<string> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      const candidate = `WO-${stamp}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const existing = await this.orderRepo.findOne({
        where: { organization_id: orgId, work_order_number: candidate },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException('Could not allocate a work order number, retry');
  }

  // ------------------------------------------------------------------ assets
  async listAssets(
    orgId: string,
    filters: {
      status?: string;
      category?: string;
      location?: string;
      q?: string;
      warranty_expiring?: string;
      page?: string;
      limit?: string;
    } = {},
  ) {
    const window = parsePagination(filters, { defaultLimit: 50, maxLimit: 200 });
    const qb = this.assetRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('a.status = :status', {
        status: requireEnum(filters.status, 'status', ASSET_STATUSES),
      });
    }
    if (filters.category) {
      qb.andWhere('a.category = :category', { category: filters.category });
    }
    if (filters.location) {
      qb.andWhere('a.location = :location', { location: filters.location });
    }
    if (filters.warranty_expiring === 'true') {
      qb.andWhere(
        'a.warranty_expiry IS NOT NULL AND a.warranty_expiry <= :until',
        { until: new Date(Date.now() + 90 * 86400000) },
      );
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(a.name) LIKE :term OR LOWER(a.asset_code) LIKE :term OR LOWER(a.serial_number) LIKE :term OR LOWER(a.manufacturer) LIKE :term)',
        { term },
      );
    }
    const [data, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return { data, total, page: window.page, limit: window.take };
  }

  /** Straight-line depreciation from the purchase date through today. */
  private netBookValue(asset: Asset): {
    accumulated_depreciation: number;
    net_book_value: number;
  } {
    const life = Number(asset.useful_life_years || 0);
    const purchase = Number(asset.purchase_value || 0);
    const residual = Number(asset.residual_value || 0);
    const purchasedOn = toDate(asset.purchase_date);
    if (!life || !purchasedOn) {
      return {
        accumulated_depreciation: round2(asset.accumulated_depreciation || 0),
        net_book_value: round2(purchase),
      };
    }
    const years = (Date.now() - purchasedOn.getTime()) / (365.25 * 86400000);
    const perYear = (purchase - residual) / life;
    const accumulated = Math.max(
      0,
      Math.min(purchase - residual, perYear * Math.min(years, life)),
    );
    return {
      accumulated_depreciation: round2(accumulated),
      net_book_value: round2(purchase - accumulated),
    };
  }

  async getAsset(orgId: string, assetId: string) {
    const asset = await this.assetRepo.findOne({
      where: { id: assetId, organization_id: orgId },
    });
    if (!asset) throw new NotFoundException('Asset not found');
    const [plans, orders, downtime] = await Promise.all([
      this.planRepo.find({
        where: { organization_id: orgId, asset_id: asset.id },
        order: { next_due_on: 'ASC' },
      }),
      this.orderRepo.find({
        where: { organization_id: orgId, asset_id: asset.id },
        order: { created_at: 'DESC' },
        take: 50,
      }),
      this.downtimeRepo.find({
        where: { organization_id: orgId, asset_id: asset.id },
        order: { started_at: 'DESC' },
        take: 50,
      }),
    ]);
    return {
      asset: { ...asset, ...this.netBookValue(asset) },
      plans,
      work_orders: orders,
      downtime_logs: downtime,
    };
  }

  async createAsset(actor: AssetActor, body: any) {
    const orgId = actor.organization_id;
    const name = requireString(body?.name, 'name', { min: 2, max: 300, required: true });
    const purchaseDate = optionalDate(body?.purchase_date, 'purchase_date');
    const warrantyExpiry = optionalDate(body?.warranty_expiry, 'warranty_expiry');
    if (purchaseDate && warrantyExpiry && warrantyExpiry < purchaseDate) {
      throw new BadRequestException('warranty_expiry cannot precede purchase_date');
    }
    const purchaseValue = requireNumber(body?.purchase_value, 'purchase_value', {
      min: 0,
    }) ?? 0;
    const residualValue = requireNumber(body?.residual_value, 'residual_value', {
      min: 0,
    }) ?? 0;
    if (residualValue > purchaseValue) {
      throw new BadRequestException('residual_value cannot exceed purchase_value');
    }
    const usefulLife =
      requireNumber(body?.useful_life_years, 'useful_life_years', { min: 1, max: 60 }) ??
      5;

    const asset = this.assetRepo.create({
      organization_id: orgId,
      asset_code: requireString(body?.asset_code, 'asset_code', { max: 80 }) || (await this.uniqueCode(orgId)),
      name,
      category: requireString(body?.category, 'category', { max: 120 }) || 'general',
      manufacturer: requireString(body?.manufacturer, 'manufacturer', { max: 200 }) || '',
      model_number: requireString(body?.model_number, 'model_number', { max: 200 }) || '',
      serial_number: requireString(body?.serial_number, 'serial_number', { max: 120 }) || '',
      location: requireString(body?.location, 'location', { max: 200 }) || '',
      custodian_name: requireString(body?.custodian_name, 'custodian_name', { max: 120 }) || '',
      criticality: requireEnum(body?.criticality || 'medium', 'criticality', ASSET_CRITICALITY),
      status: requireEnum(body?.status || 'in_service', 'status', ASSET_STATUSES),
      purchase_date: purchaseDate,
      purchase_value: purchaseValue,
      residual_value: residualValue,
      useful_life_years: usefulLife,
      warranty_expiry: warrantyExpiry,
      supplier_name: requireString(body?.supplier_name, 'supplier_name', { max: 200 }) || '',
      purchase_order_id: body?.purchase_order_id ?? null,
      meter_reading:
        requireNumber(body?.meter_reading, 'meter_reading', { min: 0, max: 999999999 }) ?? 0,
      notes: requireString(body?.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
      creator_name: actorName(actor),
    });
    asset.accumulated_depreciation = this.netBookValue(asset).accumulated_depreciation;
    const saved = await this.assetRepo.save(asset);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'asset.created',
      resource_type: 'asset',
      resource_id: saved.id,
      metadata: { asset_code: saved.asset_code, criticality: saved.criticality },
    });
    await this.webhooks?.dispatchEvent(orgId, 'asset.registered', {
      asset_id: saved.id,
      asset_code: saved.asset_code,
    });
    return saved;
  }

  async updateAsset(actor: AssetActor, assetId: string, body: any) {
    const asset = await this.assetRepo.findOne({
      where: { id: assetId, organization_id: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Asset not found');
    const patch = pickDefined(body, [
      'name',
      'category',
      'manufacturer',
      'model_number',
      'serial_number',
      'location',
      'custodian_name',
      'purchase_date',
      'purchase_value',
      'residual_value',
      'useful_life_years',
      'warranty_expiry',
      'supplier_name',
      'meter_reading',
      'notes',
    ] as const);
    if (body?.status !== undefined) {
      asset.status = requireEnum(body.status, 'status', ASSET_STATUSES);
    }
    if (body?.criticality !== undefined) {
      asset.criticality = requireEnum(body.criticality, 'criticality', ASSET_CRITICALITY);
    }
    Object.assign(asset, patch);
    asset.accumulated_depreciation = this.netBookValue(asset).accumulated_depreciation;
    const saved = await this.assetRepo.save(asset);
    await this.auditService.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id,
      action: 'asset.updated',
      resource_type: 'asset',
      resource_id: saved.id,
      metadata: { status: saved.status },
    });
    return saved;
  }

  // ------------------------------------------------------------------- plans
  async listPlans(
    orgId: string,
    filters: { asset_id?: string; due?: string } = {},
  ) {
    const qb = this.planRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.asset_id) {
      qb.andWhere('p.asset_id = :assetId', { assetId: filters.asset_id });
    }
    if (filters.due === 'true') {
      qb.andWhere('p.next_due_on IS NOT NULL AND p.next_due_on <= :until', {
        until: new Date(Date.now() + 7 * 86400000),
      });
    }
    return qb.orderBy('p.next_due_on', 'ASC').getMany();
  }

  async createPlan(actor: AssetActor, body: any) {
    const orgId = actor.organization_id;
    const assetId = requireString(body?.asset_id, 'asset_id', { required: true });
    const asset = await this.assetRepo.findOne({
      where: { id: assetId, organization_id: orgId },
    });
    if (!asset) throw new NotFoundException('Asset not found');

    const planType = requireEnum(body?.plan_type || 'calendar', 'plan_type', MAINTENANCE_PLAN_TYPES);
    const frequency = requireEnum(body?.frequency || 'monthly', 'frequency', PLAN_FREQUENCIES);
    const title = requireString(body?.title, 'title', { min: 3, max: 300, required: true });
    const intervalDays =
      requireNumber(body?.interval_days, 'interval_days', { min: 1, max: 3650 }) ??
      FREQUENCY_DAYS[frequency];
    const meterInterval =
      requireNumber(body?.meter_interval_hours, 'meter_interval_hours', { min: 0 }) ?? 0;
    if (planType === 'meter' && meterInterval <= 0) {
      throw new BadRequestException('meter plans require meter_interval_hours');
    }

    const plan = this.planRepo.create({
      organization_id: orgId,
      asset_id: asset.id,
      title,
      plan_type: planType,
      frequency,
      interval_days: intervalDays,
      meter_interval_hours: meterInterval,
      checklist_json: Array.isArray(body?.checklist)
        ? JSON.stringify(
            body.checklist.slice(0, 50).map((item: unknown, index: number) => ({
              order: index + 1,
              task: String(item).slice(0, 300),
            })),
          )
        : '[]',
      trade: requireString(body?.trade, 'trade', { max: 200 }) || '',
      estimated_cost: requireNumber(body?.estimated_cost, 'estimated_cost', { min: 0 }) ?? 0,
      is_active: body?.is_active !== false,
      next_due_on: new Date(Date.now() + intervalDays * 86400000),
      next_due_meter: Number(asset.meter_reading || 0) + meterInterval,
      created_by: actor.id,
    });
    const saved = await this.planRepo.save(plan);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'maintenance.plan.created',
      resource_type: 'maintenance_plan',
      resource_id: saved.id,
      metadata: { asset_id: asset.id, plan_type: planType },
    });
    await this.webhooks?.dispatchEvent(orgId, 'maintenance.plan.created', {
      plan_id: saved.id,
      asset_id: asset.id,
      next_due_on: saved.next_due_on,
    });
    return saved;
  }

  // ------------------------------------------------------------- work orders
  async listWorkOrders(
    orgId: string,
    filters: {
      status?: string;
      asset_id?: string;
      work_order_type?: string;
      q?: string;
      page?: string;
      limit?: string;
    } = {},
  ) {
    const window = parsePagination(filters, { defaultLimit: 50, maxLimit: 200 });
    const qb = this.orderRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('w.status = :status', {
        status: requireEnum(filters.status, 'status', WORK_ORDER_STATUSES),
      });
    }
    if (filters.asset_id) {
      qb.andWhere('w.asset_id = :assetId', { assetId: filters.asset_id });
    }
    if (filters.work_order_type) {
      qb.andWhere('w.work_order_type = :type', {
        type: requireEnum(filters.work_order_type, 'work_order_type', WORK_ORDER_TYPES),
      });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(w.title) LIKE :term OR LOWER(w.work_order_number) LIKE :term OR LOWER(w.asset_name) LIKE :term)',
        { term },
      );
    }
    const [data, total] = await qb
      .orderBy('w.created_at', 'DESC')
      .skip(window.skip)
      .take(window.take)
      .getManyAndCount();
    return { data, total, page: window.page, limit: window.take };
  }

  /** Creates a work order, or releases a plan-driven one when attached. */
  async createWorkOrder(actor: AssetActor, body: any) {
    const orgId = actor.organization_id;
    const assetId = requireString(body?.asset_id, 'asset_id', { required: true });
    const asset = await this.assetRepo.findOne({
      where: { id: assetId, organization_id: orgId },
    });
    if (!asset) throw new NotFoundException('Asset not found');
    const workOrderType = requireEnum(
      body?.work_order_type || 'corrective',
      'work_order_type',
      WORK_ORDER_TYPES,
    );
    const partsUsed = Array.isArray(body?.parts_used)
      ? body.parts_used.slice(0, 100).map((part: any) => ({
          description: String(part?.description || '').slice(0, 300),
          quantity: Math.max(1, Number(part?.quantity) || 1),
          unit_cost: Math.max(0, Number(part?.unit_cost) || 0),
          ...(part?.inventory_item_id ? { inventory_item_id: String(part.inventory_item_id) } : {}),
        }))
      : [];
    const partsCost = round2(
      partsUsed.reduce((sum: number, part: any) => sum + part.quantity * part.unit_cost, 0),
    );

    const order = this.orderRepo.create({
      organization_id: orgId,
      work_order_number: await this.uniqueOrderNumber(orgId),
      asset_id: asset.id,
      asset_name: asset.name,
      asset_code: asset.asset_code,
      plan_id: body?.plan_id ?? null,
      work_order_type: workOrderType,
      status: 'open',
      title: requireString(body?.title, 'title', { min: 3, max: 200, required: true }),
      description: requireString(body?.description, 'description', { max: 2000 }) || '',
      priority: requireEnum(body?.priority || 'medium', 'priority', [
        'low',
        'medium',
        'high',
        'urgent',
      ]),
      technician_name: requireString(body?.technician_name, 'technician_name', { max: 200 }) || '',
      technician_id: body?.technician_id ?? null,
      parts_used: partsUsed,
      parts_cost: partsCost,
      labour_hours: requireNumber(body?.labour_hours, 'labour_hours', { min: 0, max: 100000 }) ?? 0,
      labour_rate: requireNumber(body?.labour_rate, 'labour_rate', { min: 0 }) ?? 0,
      estimated_cost: requireNumber(body?.estimated_cost, 'estimated_cost', { min: 0 }) ?? 0,
      created_by: actor.id,
      creator_name: actorName(actor),
    });
    const saved = await this.orderRepo.save(order);

    // A corrective / breakdown order marks the asset as under maintenance.
    if (workOrderType === 'breakdown' || workOrderType === 'corrective') {
      asset.status = 'under_maintenance';
      await this.assetRepo.save(asset);
    }
    if (workOrderType === 'breakdown') {
      await this.downtimeRepo.save(
        this.downtimeRepo.create({
          organization_id: orgId,
          asset_id: asset.id,
          work_order_id: saved.id,
          started_at: new Date(),
          downtime_type: 'unplanned',
          reason: saved.title,
          recorded_by_name: actorName(actor),
        }),
      );
    }
    // A plan-driven order consumes the plan schedule.
    if (saved.plan_id) {
      const plan = await this.planRepo.findOne({
        where: { id: saved.plan_id, organization_id: orgId },
      });
      if (plan) {
        plan.last_performed_on = new Date();
        plan.last_performed_meter = Number(asset.meter_reading || 0);
        plan.next_due_on = new Date(
          Date.now() + Number(plan.interval_days || 30) * 86400000,
        );
        plan.next_due_meter = Number(asset.meter_reading || 0) + Number(plan.meter_interval_hours || 0);
        await this.planRepo.save(plan);
      }
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'maintenance.order.created',
      resource_type: 'maintenance_work_order',
      resource_id: saved.id,
      metadata: {
        asset_id: asset.id,
        work_order_type: workOrderType,
        parts_cost: partsCost,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'maintenance.order.created', {
      work_order_id: saved.id,
      asset_id: asset.id,
      work_order_type: workOrderType,
    });
    return saved;
  }

  async updateWorkOrder(actor: AssetActor, orderId: string, body: any) {
    const orgId = actor.organization_id;
    const order = await this.orderRepo.findOne({
      where: { id: orderId, organization_id: orgId },
    });
    if (!order) throw new NotFoundException('Work order not found');

    if (body?.status !== undefined) {
      const status = requireEnum(body.status, 'status', WORK_ORDER_STATUSES);
      if (status !== order.status) {
        if (!WORK_ORDER_TRANSITIONS[order.status].includes(status)) {
          throw new BadRequestException(
            `A ${order.status} work order cannot move to ${status}`,
          );
        }
        if (status === 'in_progress' && !order.started_at) order.started_at = new Date();
        if (status === 'completed') {
          order.completed_at = new Date();
          const parts = Array.isArray(body?.parts_used) ? body.parts_used : order.parts_used;
          order.parts_used = parts.map((part: any) => ({
            description: String(part?.description || '').slice(0, 300),
            quantity: Math.max(1, Number(part?.quantity) || 1),
            unit_cost: Math.max(0, Number(part?.unit_cost) || 0),
          }));
          order.parts_cost = round2(
            order.parts_used.reduce((s, p) => s + p.quantity * p.unit_cost, 0),
          );
          const labourHours = requireNumber(
            body?.labour_hours ?? order.labour_hours,
            'labour_hours',
            { min: 0 },
          );
          order.labour_hours = labourHours ?? 0;
          const labourRate = requireNumber(
            body?.labour_rate ?? order.labour_rate,
            'labour_rate',
            { min: 0 },
          );
          order.labour_rate = labourRate ?? 0;
          order.actual_cost = round2(
            order.parts_cost + Number(order.labour_hours) * Number(order.labour_rate),
          );
          order.completion_notes =
            requireString(body?.completion_notes, 'completion_notes', { max: 4000 }) || '';
          order.downtime_minutes =
            requireNumber(body?.downtime_minutes, 'downtime_minutes', { min: 0, max: 100000 }) ??
            order.downtime_minutes;
          if (order.started_at) {
            order.downtime_minutes = Math.max(
              order.downtime_minutes,
              Math.round(
                (new Date().getTime() - new Date(order.started_at).getTime()) / 60000,
              ),
            );
          }
        }
        if (status === 'verified') {
          order.verified_at = new Date();
          order.verified_by = actor.id;
          order.verification_notes =
            requireString(body?.verification_notes, 'verification_notes', { max: 4000 }) || '';
        }
        order.status = status;
      }
    }

    const patch = pickDefined(body, [
      'title',
      'description',
      'priority',
      'technician_name',
      'technician_id',
      'estimated_cost',
    ] as const);
    Object.assign(order, patch);
    const saved = await this.orderRepo.save(order);

    // Completing the last open order returns the asset to service.
    if (saved.status === 'completed') {
      const asset = await this.assetRepo.findOne({
        where: { id: saved.asset_id, organization_id: orgId },
      });
      if (asset && asset.status === 'under_maintenance') {
        const remaining = await this.orderRepo.count({
          where: {
            organization_id: orgId,
            asset_id: asset.id,
            status: 'open' as any,
          },
        });
        if (!remaining) asset.status = 'in_service';
        await this.assetRepo.save(asset);
      }
    }
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'maintenance.order.updated',
      resource_type: 'maintenance_work_order',
      resource_id: saved.id,
      metadata: { status: saved.status, actual_cost: saved.actual_cost },
    });
    await this.webhooks?.dispatchEvent(orgId, 'maintenance.order.updated', {
      work_order_id: saved.id,
      status: saved.status,
      actual_cost: saved.actual_cost,
    });
    return saved;
  }

  async closeDowntime(actor: AssetActor, downtimeId: string, body: any) {
    const log = await this.downtimeRepo.findOne({
      where: { id: downtimeId, organization_id: actor.organization_id },
    });
    if (!log) throw new NotFoundException('Downtime log not found');
    if (log.ended_at) throw new ConflictException('This downtime log is already closed');
    const endedAt = optionalDate(body?.ended_at, 'ended_at') ?? new Date();
    if (endedAt < log.started_at) {
      throw new BadRequestException('ended_at cannot precede started_at');
    }
    log.ended_at = endedAt;
    log.duration_minutes = Math.max(
      1,
      Math.round((endedAt.getTime() - new Date(log.started_at).getTime()) / 60000),
    );
    log.production_loss_value =
      requireNumber(body?.production_loss_value, 'production_loss_value', { min: 0 }) ?? 0;
    log.downtime_type = requireString(body?.downtime_type, 'downtime_type', { max: 30 }) ||
      log.downtime_type;
    log.reason = requireString(body?.reason, 'reason', { max: 500 }) || log.reason;
    const saved = await this.downtimeRepo.save(log);
    await this.webhooks?.dispatchEvent(actor.organization_id, 'asset.downtime.closed', {
      downtime_id: saved.id,
      asset_id: saved.asset_id,
      duration_minutes: saved.duration_minutes,
    });
    return saved;
  }

  // ------------------------------------------------------------------ summary
  async getSummary(orgId: string) {
    const [assets, orders, plans, downtime] = await Promise.all([
      this.assetRepo.find({ where: { organization_id: orgId } }),
      this.orderRepo.find({ where: { organization_id: orgId } }),
      this.planRepo.find({ where: { organization_id: orgId } }),
      this.downtimeRepo.find({ where: { organization_id: orgId } }),
    ]);

    const now = Date.now();
    const openOrders = orders.filter(
      (o) => !['completed', 'verified', 'cancelled'].includes(o.status),
    );
    const verified = orders.filter((o) => o.status === 'verified' || o.status === 'completed');

    // MTTR: average duration of completed work orders.
    const mttrMinutes = (() => {
      const measured = verified.filter((o) => o.started_at && o.completed_at);
      if (!measured.length) return null;
      return Math.round(
        measured.reduce(
          (sum, o) =>
            sum +
            (new Date(o.completed_at).getTime() - new Date(o.started_at).getTime()) /
              60000,
          0,
        ) / measured.length,
      );
    })();

    // MTBF: mean time between breakdown work orders per asset population.
    const breakdowns = orders.filter((o) => o.work_order_type === 'breakdown');
    const mttdMinutes = (() => {
      const closed = downtime.filter((d) => d.ended_at);
      if (!closed.length) return null;
      return Math.round(
        closed.reduce((sum, d) => sum + Number(d.duration_minutes || 0), 0) / closed.length,
      );
    })();

    const availability = (() => {
      const assetCount = assets.length || 1;
      const inService = assets.filter((a) => a.status === 'in_service').length;
      return Number(((inService / assetCount) * 100).toFixed(1));
    })();

    const maintenanceCost = round2(
      verified.reduce((sum, o) => sum + Number(o.actual_cost || 0), 0),
    );

    const nextDue = plans
      .filter((p) => p.is_active && p.next_due_on)
      .map((p) => ({
        plan_id: p.id,
        asset_id: p.asset_id,
        title: p.title,
        next_due_on: p.next_due_on,
        overdue: new Date(p.next_due_on).getTime() < now,
      }))
      .sort(
        (a, b) => new Date(a.next_due_on).getTime() - new Date(b.next_due_on).getTime(),
      )
      .slice(0, 12);

    return {
      assets: {
        total: assets.length,
        in_service: assets.filter((a) => a.status === 'in_service').length,
        under_maintenance: assets.filter((a) => a.status === 'under_maintenance').length,
        out_of_service: assets.filter((a) => a.status === 'out_of_service' || a.status === 'retired' || a.status === 'disposed').length,
        critical: assets.filter((a) => a.criticality === 'critical').length,
        warranty_expiring_90d: assets.filter(
          (a) => a.warranty_expiry && new Date(a.warranty_expiry).getTime() <= now + 90 * 86400000,
        ).length,
        net_book_value: round2(
          assets.reduce((sum, a) => sum + this.netBookValue(a).net_book_value, 0),
        ),
        accumulated_depreciation: round2(
          assets.reduce((sum, a) => sum + this.netBookValue(a).accumulated_depreciation, 0),
        ),
      },
      maintenance: {
        open_orders: openOrders.length,
        plans: plans.filter((p) => p.is_active).length,
        overdue_plans: plans.filter(
          (p) => p.is_active && p.next_due_on && new Date(p.next_due_on).getTime() < now,
        ).length,
        completed_orders: verified.length,
        maintenance_cost: maintenanceCost,
        mttr_minutes: mttrMinutes,
        mttd_minutes: mttdMinutes,
        breakdowns: breakdowns.length,
        availability_pct: availability,
      },
      next_due: nextDue,
    };
  }
}