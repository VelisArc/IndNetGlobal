import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';

import {
  AtpDemand,
  AtpSupply,
  AtpSnapshot,
  AtpPromise,
  AtpPolicy,
  AtpEvent,
} from './entities';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  calculateAtp,
  pegDemandToSupply,
  roundQty,
} from './atp-math.util';
import {
  CreateDemandDto,
  UpdateDemandDto,
  CreateSupplyDto,
  UpdateSupplyDto,
  CreateSnapshotDto,
  UpdatePolicyDto,
  CalculateAtpDto,
  PromiseDemandDto,
  ListQuery,
} from './dto';

const PAGE_LIMIT_DEFAULT = 50;
const PAGE_LIMIT_MAX = 200;
const DEFAULT_HORIZON_DAYS = 90;
const DEFAULT_HORIZON: 'daily' | 'weekly' | 'monthly' = 'daily';

export interface AtpActor {
  id: string;
  organization_id: string;
}

@Injectable()
export class AtpService {
  private readonly logger = new Logger(AtpService.name);

  constructor(
    @InjectRepository(AtpDemand)
    private readonly demands: Repository<AtpDemand>,
    @InjectRepository(AtpSupply)
    private readonly supplies: Repository<AtpSupply>,
    @InjectRepository(AtpSnapshot)
    private readonly snapshots: Repository<AtpSnapshot>,
    @InjectRepository(AtpPromise)
    private readonly promises: Repository<AtpPromise>,
    @InjectRepository(AtpPolicy)
    private readonly policies: Repository<AtpPolicy>,
    @InjectRepository(AtpEvent)
    private readonly events: Repository<AtpEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private actor(userId: string, organizationId: string): AtpActor {
    return { id: userId, organization_id: organizationId };
  }

  private async log(
    actor: AtpActor,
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
      this.logger.warn(`ATP audit ${action} failed: ${String(error)}`);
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
      this.logger.warn(`ATP event ${topic} failed: ${String(error)}`);
    }
  }

  private async writeEvent(
    organizationId: string,
    entityType: string,
    entityId: string,
    action: string,
    detail?: string | null,
    actorUserId?: string | null,
  ): Promise<void> {
    const event = this.events.create({
      organizationId,
      entityType,
      entityId,
      action,
      detail,
      actorUserId,
    });
    await this.events.save(event);
  }

  private async policyOrDefault(organizationId: string, itemId?: string, warehouseId?: string): Promise<AtpPolicy | null> {
    const where: Record<string, unknown> = { organizationId };
    if (itemId) where['itemId'] = itemId;
    if (warehouseId) where['warehouseId'] = warehouseId;

    return this.policies.findOne({
      where,
      order: { itemId: 'DESC', warehouseId: 'DESC' },
    });
  }

  private async getPolicyDefaults(): Promise<any> {
    return {
      timeFenceDays: 0,
      demandTimeFenceDays: 0,
      supplyTimeFenceDays: 0,
      horizonDays: DEFAULT_HORIZON_DAYS,
      includeSafetyStock: true,
      includeOnHand: true,
      includePurchaseOrders: true,
      includeProductionOrders: true,
      includeTransfersIn: true,
      includeForecasts: false,
      consumptionMethod: 'forward' as const,
      peggingEnabled: true,
      autoPromise: true,
    };
  }

  /* ---------- Demands ---------- */

  async listDemands(organizationId: string, query: ListQuery) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? PAGE_LIMIT_DEFAULT, 1), PAGE_LIMIT_MAX);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { organizationId };
    if (query.itemId) where['itemId'] = query.itemId;
    if (query.warehouseId) where['warehouseId'] = query.warehouseId;
    if (query.demandType) where['demandType'] = query.demandType;

    const [data, total] = await this.demands.findAndCount({
      where,
      order: { requiredDate: 'ASC', createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getDemand(organizationId: string, id: string) {
    const demand = await this.demands.findOne({ where: { id, organizationId } });
    if (!demand) throw new NotFoundException('ATP demand not found');
    return demand;
  }

  async createDemand(actor: AtpActor, dto: CreateDemandDto) {
    const demand = this.demands.create({
      organizationId: actor.organization_id,
      itemId: dto.itemId,
      itemCode: dto.itemCode,
      itemName: dto.itemName,
      warehouseId: dto.warehouseId ?? null,
      warehouseCode: dto.warehouseCode ?? null,
      demandType: dto.demandType,
      sourceId: dto.sourceId ?? null,
      sourceCode: dto.sourceCode ?? null,
      quantity: dto.quantity,
      requiredDate: new Date(dto.requiredDate),
      priority: dto.priority ?? 0,
      notes: dto.notes ?? null,
    });
    const saved = await this.demands.save(demand);

    await this.log(actor, 'demand_created', 'atp_demand', saved.id, { itemId: saved.itemId, quantity: saved.quantity });
    await this.emit(actor.organization_id, 'atp.demand_created', { demandId: saved.id, itemId: saved.itemId });
    await this.writeEvent(actor.organization_id, 'atp_demand', saved.id, 'demand_created', `Demand ${saved.quantity} created`);

    return saved;
  }

  async updateDemand(actor: AtpActor, id: string, dto: UpdateDemandDto) {
    const demand = await this.getDemand(actor.organization_id, id);
    const before = { ...demand };
    Object.assign(demand, {
      itemCode: dto.itemCode ?? demand.itemCode,
      itemName: dto.itemName ?? demand.itemName,
      warehouseId: dto.warehouseId ?? demand.warehouseId,
      warehouseCode: dto.warehouseCode ?? demand.warehouseCode,
      demandType: dto.demandType ?? demand.demandType,
      sourceId: dto.sourceId ?? demand.sourceId,
      sourceCode: dto.sourceCode ?? demand.sourceCode,
      quantity: dto.quantity ?? demand.quantity,
      requiredDate: dto.requiredDate ? new Date(dto.requiredDate) : demand.requiredDate,
      priority: dto.priority ?? demand.priority,
      notes: dto.notes ?? demand.notes,
    });
    const saved = await this.demands.save(demand);

    await this.log(actor, 'demand_updated', 'atp_demand', saved.id, { before, after: saved });
    await this.emit(actor.organization_id, 'atp.demand_updated', { demandId: saved.id });
    await this.writeEvent(actor.organization_id, 'atp_demand', saved.id, 'demand_updated', 'Demand updated');

    return saved;
  }

  async deleteDemand(actor: AtpActor, id: string) {
    const demand = await this.getDemand(actor.organization_id, id);
    await this.demands.remove(demand);
    await this.log(actor, 'demand_deleted', 'atp_demand', id, { itemId: demand.itemId });
    await this.emit(actor.organization_id, 'atp.demand_deleted', { demandId: id });
    await this.writeEvent(actor.organization_id, 'atp_demand', id, 'demand_deleted', 'Demand deleted');
    return { deleted: true };
  }

  /* ---------- Supplies ---------- */

  async listSupplies(organizationId: string, query: ListQuery) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? PAGE_LIMIT_DEFAULT, 1), PAGE_LIMIT_MAX);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { organizationId };
    if (query.itemId) where['itemId'] = query.itemId;
    if (query.warehouseId) where['warehouseId'] = query.warehouseId;
    if (query.supplyType) where['supplyType'] = query.supplyType;

    const [data, total] = await this.supplies.findAndCount({
      where,
      order: { availableDate: 'ASC', createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getSupply(organizationId: string, id: string) {
    const supply = await this.supplies.findOne({ where: { id, organizationId } });
    if (!supply) throw new NotFoundException('ATP supply not found');
    return supply;
  }

  async createSupply(actor: AtpActor, dto: CreateSupplyDto) {
    const supply = this.supplies.create({
      organizationId: actor.organization_id,
      itemId: dto.itemId,
      itemCode: dto.itemCode,
      itemName: dto.itemName,
      warehouseId: dto.warehouseId ?? null,
      warehouseCode: dto.warehouseCode ?? null,
      supplyType: dto.supplyType,
      sourceId: dto.sourceId ?? null,
      sourceCode: dto.sourceCode ?? null,
      quantity: dto.quantity,
      availableDate: new Date(dto.availableDate),
      committedQuantity: 0,
      expiresOn: dto.expiresOn ? new Date(dto.expiresOn) : null,
      notes: dto.notes ?? null,
    });
    const saved = await this.supplies.save(supply);

    await this.log(actor, 'supply_created', 'atp_supply', saved.id, { itemId: saved.itemId, quantity: saved.quantity });
    await this.emit(actor.organization_id, 'atp.supply_created', { supplyId: saved.id, itemId: saved.itemId });
    await this.writeEvent(actor.organization_id, 'atp_supply', saved.id, 'supply_created', `Supply ${saved.quantity} created`);

    return saved;
  }

  async updateSupply(actor: AtpActor, id: string, dto: UpdateSupplyDto) {
    const supply = await this.getSupply(actor.organization_id, id);
    const before = { ...supply };
    Object.assign(supply, {
      itemCode: dto.itemCode ?? supply.itemCode,
      itemName: dto.itemName ?? supply.itemName,
      warehouseId: dto.warehouseId ?? supply.warehouseId,
      warehouseCode: dto.warehouseCode ?? supply.warehouseCode,
      supplyType: dto.supplyType ?? supply.supplyType,
      sourceId: dto.sourceId ?? supply.sourceId,
      sourceCode: dto.sourceCode ?? supply.sourceCode,
      quantity: dto.quantity ?? supply.quantity,
      availableDate: dto.availableDate ? new Date(dto.availableDate) : supply.availableDate,
      expiresOn: dto.expiresOn ? new Date(dto.expiresOn) : supply.expiresOn,
      notes: dto.notes ?? supply.notes,
    });
    const saved = await this.supplies.save(supply);

    await this.log(actor, 'supply_updated', 'atp_supply', saved.id, { before, after: saved });
    await this.emit(actor.organization_id, 'atp.supply_updated', { supplyId: saved.id });
    await this.writeEvent(actor.organization_id, 'atp_supply', saved.id, 'supply_updated', 'Supply updated');

    return saved;
  }

  async deleteSupply(actor: AtpActor, id: string) {
    const supply = await this.getSupply(actor.organization_id, id);
    await this.supplies.remove(supply);
    await this.log(actor, 'supply_deleted', 'atp_supply', id, { itemId: supply.itemId });
    await this.emit(actor.organization_id, 'atp.supply_deleted', { supplyId: id });
    await this.writeEvent(actor.organization_id, 'atp_supply', id, 'supply_deleted', 'Supply deleted');
    return { deleted: true };
  }

  /* ---------- ATP Calculation ---------- */

  async calculateAtp(actor: AtpActor, dto: CalculateAtpDto) {
    const policy = await this.policyOrDefault(actor.organization_id, dto.itemId, dto.warehouseId);
    const policyInput = policy ?? (await this.getPolicyDefaults());

    const horizonDays = dto.horizonDays ?? policyInput.horizonDays;
    const horizon = dto.horizon ?? DEFAULT_HORIZON;

    const [demands, supplies, onHandSupply, safetyStockSupply] = await Promise.all([
      this.demands.find({
        where: { organizationId: actor.organization_id, itemId: dto.itemId },
        select: ['id', 'itemId', 'warehouseId', 'demandType', 'sourceId', 'quantity', 'requiredDate', 'priority'],
      }),
      this.supplies.find({
        where: { organizationId: actor.organization_id, itemId: dto.itemId },
        select: ['id', 'itemId', 'warehouseId', 'supplyType', 'sourceId', 'quantity', 'availableDate', 'committedQuantity', 'expiresOn'],
      }),
      this.supplies.find({
        where: { organizationId: actor.organization_id, itemId: dto.itemId, supplyType: 'on_hand' },
        select: ['quantity'],
      }),
      this.supplies.find({
        where: { organizationId: actor.organization_id, itemId: dto.itemId, supplyType: 'safety_stock' },
        select: ['quantity'],
      }),
    ]);

    const onHand = onHandSupply.reduce((sum, s) => sum + Number(s.quantity || 0), 0);
    const safetyStock = safetyStockSupply.reduce((sum, s) => sum + Number(s.quantity || 0), 0);

    const demandInputs = demands.map((d) => ({
      id: d.id,
      itemId: d.itemId,
      warehouseId: d.warehouseId,
      demandType: d.demandType,
      sourceId: d.sourceId,
      quantity: Number(d.quantity),
      requiredDate: d.requiredDate,
      priority: d.priority,
    }));

    const supplyInputs = supplies.map((s) => ({
      id: s.id,
      itemId: s.itemId,
      warehouseId: s.warehouseId,
      supplyType: s.supplyType,
      sourceId: s.sourceId,
      quantity: Number(s.quantity),
      availableDate: s.availableDate,
      committedQuantity: Number(s.committedQuantity || 0),
      expiresOn: s.expiresOn,
    }));

    const result = calculateAtp({
      demands: demandInputs,
      supplies: supplyInputs,
      policy: { ...policyInput, horizonDays },
      onHand,
      safetyStock,
      snapshotDate: new Date(),
    });

    if (dto.forceRecalc || !await this.snapshots.findOne({
      where: { organizationId: actor.organization_id, itemId: dto.itemId, snapshotDate: new Date(), horizon },
    })) {
      const snapshot = this.snapshots.create({
        organizationId: actor.organization_id,
        itemId: dto.itemId,
        itemCode: demands[0]?.itemCode ?? supplies[0]?.itemCode ?? '',
        itemName: demands[0]?.itemName ?? supplies[0]?.itemName ?? '',
        warehouseId: dto.warehouseId ?? null,
        warehouseCode: '',
        snapshotDate: new Date(),
        horizon,
        onHand: result.onHand,
        availableToPromise: result.availableToPromise,
        capableToPromise: result.capableToPromise,
        netChange: result.netChange,
        firstPromiseDate: result.firstPromiseDate ? new Date(result.firstPromiseDate) : null,
        firstCpPromiseDate: result.firstCpPromiseDate ? new Date(result.firstCpPromiseDate) : null,
        dailyNetting: result.daily.reduce((acc, d) => ({ ...acc, [d.date]: d }), {}),
        weeklyNetting: result.weekly.reduce((acc, d) => ({ ...acc, [d.date]: d }), {}),
        monthlyNetting: result.monthly.reduce((acc, d) => ({ ...acc, [d.date]: d }), {}),
        totalDemand: result.totalDemand,
        totalSupply: result.totalSupply,
      });
      await this.snapshots.save(snapshot);
    }

    await this.emit(actor.organization_id, 'atp.calculated', { itemId: dto.itemId, atp: result.availableToPromise, ctp: result.capableToPromise });

    return result;
  }

  async getLatestSnapshot(organizationId: string, itemId: string, warehouseId?: string, horizon: 'daily' | 'weekly' | 'monthly' = 'daily') {
    return this.snapshots.findOne({
      where: { organizationId, itemId, warehouseId, horizon },
      order: { snapshotDate: 'DESC' },
    });
  }

  async listSnapshots(organizationId: string, query: ListQuery) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? PAGE_LIMIT_DEFAULT, 1), PAGE_LIMIT_MAX);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { organizationId };
    if (query.itemId) where['itemId'] = query.itemId;
    if (query.warehouseId) where['warehouseId'] = query.warehouseId;

    const [data, total] = await this.snapshots.findAndCount({
      where,
      order: { snapshotDate: 'DESC' },
      skip,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async promiseDemand(actor: AtpActor, dto: PromiseDemandDto) {
    const demand = await this.getDemand(actor.organization_id, dto.demandId);
    const supply = dto.supplyId ? await this.getSupply(actor.organization_id, dto.supplyId) : null;

    const policy = await this.policyOrDefault(actor.organization_id, demand.itemId, demand.warehouseId);
    const policyInput = policy ?? (await this.getPolicyDefaults());

    const supplies = await this.supplies.find({
      where: { organizationId: actor.organization_id, itemId: demand.itemId },
      select: ['id', 'itemId', 'warehouseId', 'supplyType', 'sourceId', 'quantity', 'availableDate', 'committedQuantity', 'expiresOn'],
    });

    const supplyInputs = supplies.map((s) => ({
      id: s.id,
      itemId: s.itemId,
      warehouseId: s.warehouseId,
      supplyType: s.supplyType,
      sourceId: s.sourceId,
      quantity: Number(s.quantity),
      availableDate: s.availableDate,
      committedQuantity: Number(s.committedQuantity || 0),
      expiresOn: s.expiresOn,
    }));

    const pegs = pegDemandToSupply(dto.quantity, supplyInputs, policyInput);

    if (policyInput.autoPromise && pegs.length > 0) {
      const promise = this.promises.create({
        organizationId: actor.organization_id,
        demandId: dto.demandId,
        supplyId: dto.supplyId ?? null,
        itemId: demand.itemId,
        quantity: dto.quantity,
        promisedDate: new Date(dto.promisedDate),
        isCtp: dto.isCtp ?? false,
        pegChain: pegs,
      });
      await this.promises.save(promise);

      // Update supply committed quantities
      for (const peg of pegs) {
        await this.supplies.increment({ id: peg.supplyId }, 'committedQuantity', peg.quantity);
      }

      await this.log(actor, 'demand_promised', 'atp_promise', promise.id, { demandId: demand.id, quantity: dto.quantity });
      await this.emit(actor.organization_id, 'atp.demand_promised', { promiseId: promise.id, demandId: demand.id });
      await this.writeEvent(actor.organization_id, 'atp_promise', promise.id, 'demand_promised', `Demand promised with ${pegs.length} supply pegs`);

      return { promise, pegs };
    }

    return { promise: null, pegs };
  }

  async listPromises(organizationId: string, query: ListQuery) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? PAGE_LIMIT_DEFAULT, 1), PAGE_LIMIT_MAX);
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = { organizationId };
    if (query.itemId) where['itemId'] = query.itemId;

    const [data, total] = await this.promises.findAndCount({
      where,
      order: { promisedDate: 'ASC', createdAt: 'DESC' },
      skip,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  /* ---------- Policies ---------- */

  async getPolicy(organizationId: string, itemId?: string, warehouseId?: string) {
    return this.policyOrDefault(organizationId, itemId, warehouseId);
  }

  async upsertPolicy(actor: AtpActor, dto: UpdatePolicyDto) {
    let policy: AtpPolicy | null = null;

    if (dto.itemId) {
      policy = await this.policies.findOne({
        where: { organizationId: actor.organization_id, itemId: dto.itemId, warehouseId: dto.warehouseId ?? null },
      });
    }

    if (!policy) {
      policy = this.policies.create({ organizationId: actor.organization_id });
    }

    Object.assign(policy, {
      itemId: dto.itemId ?? policy.itemId ?? null,
      warehouseId: dto.warehouseId ?? policy.warehouseId ?? null,
      timeFenceDays: dto.timeFenceDays ?? policy.timeFenceDays,
      demandTimeFenceDays: dto.demandTimeFenceDays ?? policy.demandTimeFenceDays,
      supplyTimeFenceDays: dto.supplyTimeFenceDays ?? policy.supplyTimeFenceDays,
      horizonDays: dto.horizonDays ?? policy.horizonDays,
      includeSafetyStock: dto.includeSafetyStock ?? policy.includeSafetyStock,
      includeOnHand: dto.includeOnHand ?? policy.includeOnHand,
      includePurchaseOrders: dto.includePurchaseOrders ?? policy.includePurchaseOrders,
      includeProductionOrders: dto.includeProductionOrders ?? policy.includeProductionOrders,
      includeTransfersIn: dto.includeTransfersIn ?? policy.includeTransfersIn,
      includeForecasts: dto.includeForecasts ?? policy.includeForecasts,
      consumptionMethod: dto.consumptionMethod ?? policy.consumptionMethod,
      peggingEnabled: dto.peggingEnabled ?? policy.peggingEnabled,
      autoPromise: dto.autoPromise ?? policy.autoPromise,
    });

    const saved = await this.policies.save(policy);
    await this.log(actor, 'policy_upserted', 'atp_policy', saved.id, { itemId: saved.itemId, warehouseId: saved.warehouseId });
    await this.emit(actor.organization_id, 'atp.policy_upserted', { policyId: saved.id });
    await this.writeEvent(actor.organization_id, 'atp_policy', saved.id, 'policy_upserted', 'ATP policy upserted');

    return saved;
  }

  async listPolicies(organizationId: string) {
    return this.policies.find({ where: { organizationId }, order: { createdAt: 'DESC' } });
  }
}