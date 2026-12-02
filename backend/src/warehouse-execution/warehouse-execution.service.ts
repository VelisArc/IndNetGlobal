import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditService } from '../audit/audit.service';
import {
  optionalDate,
  optionalUuid,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import { DataSource, Repository } from 'typeorm';
import {
  WmsCycleCount,
  WmsDockAppointment,
  WmsLocation,
  WmsLocationStock,
  WmsPackStatus,
  WmsPackTask,
  WmsPickTask,
  WmsPutawayTask,
  WmsSlottingRule,
  WmsWave,
  WMS_APPOINTMENT_DIRECTIONS,
  WMS_APPOINTMENT_STATUSES,
  WMS_LOCATION_STATUSES,
  WMS_LOCATION_TYPES,
  WMS_PACK_STATUSES,
  WMS_PICK_STATUSES,
  WMS_PUTAWAY_STATUSES,
  WmsVelocityClass,
  WMS_VELOCITY_CLASSES,
  WMS_WAVE_PRIORITIES,
  WMS_WAVE_STATUSES,
} from './entities/wms.entity';
import {
  abcClassify,
  cycleCountSample,
  putawayScore,
  round2,
  sequencePickPath,
  slottingScore,
  varianceStatus,
  waveFeasibility,
} from './wms-math.util';

const WAVE_TRANSITIONS: Record<string, string[]> = {
  draft: ['released', 'cancelled'],
  released: ['picking', 'cancelled'],
  picking: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const APPOINTMENT_TRANSITIONS: Record<string, string[]> = {
  scheduled: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['loading', 'cancelled'],
  loading: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
};

type Actor = { id?: string; user_id?: string; organization_id: string };

@Injectable()
export class WarehouseExecutionService {
  constructor(
    @InjectRepository(WmsLocation) private readonly locations: Repository<WmsLocation>,
    @InjectRepository(WmsSlottingRule) private readonly rules: Repository<WmsSlottingRule>,
    @InjectRepository(WmsWave) private readonly waves: Repository<WmsWave>,
    @InjectRepository(WmsPickTask) private readonly picks: Repository<WmsPickTask>,
    @InjectRepository(WmsPackTask) private readonly packs: Repository<WmsPackTask>,
    @InjectRepository(WmsPutawayTask) private readonly putaways: Repository<WmsPutawayTask>,
    @InjectRepository(WmsCycleCount) private readonly counts: Repository<WmsCycleCount>,
    @InjectRepository(WmsDockAppointment) private readonly appointments: Repository<WmsDockAppointment>,
    @InjectRepository(WmsLocationStock) private readonly stocks: Repository<WmsLocationStock>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private round2 = round2;

  private providedUuid(value: unknown, field: string): boolean {
    if (value === undefined || value === null || value === '') return false;
    try {
      optionalUuid(value, field);
      return true;
    } catch {
      return false;
    }
  }

  private async writeAudit(
    actor: Actor,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.audit.log({
      organization_id: actor.organization_id,
      actor_user_id: actor.id || actor.user_id,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata,
    });
  }

  private emit(orgId: string, topic: string, data: Record<string, unknown>): void {
    try {
      this.webhooks?.dispatchEvent(orgId, topic, data);
    } catch {
      // Event delivery must never roll back a committed warehouse operation.
    }
  }

  private async nextNumber(
    prefix: string,
    orgId: string,
    repo: Repository<any>,
    field: string,
  ): Promise<string> {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const stamp = `${start.getFullYear()}${String(start.getMonth() + 1).padStart(2, '0')}${String(start.getDate()).padStart(2, '0')}`;
    let sequence = (await repo.count({ where: { organization_id: orgId } })) + 1;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const number = `${prefix}-${stamp}-${String(sequence).padStart(4, '0')}`;
      const existing = await repo
        .createQueryBuilder('doc')
        .where('doc.organization_id = :orgId', { orgId })
        .andWhere(`doc.${field} = :number`, { number })
        .getOne();
      if (!existing) return number;
      sequence += 1;
    }
    throw new ConflictException('Unable to allocate a unique document number');
  }

  private async getLocation(orgId: string, id: string): Promise<WmsLocation> {
    const location = await this.locations.findOne({
      where: { id, organization_id: orgId },
    });
    if (!location) throw new NotFoundException('Location not found');
    return location;
  }

  private async getWave(orgId: string, id: string): Promise<WmsWave> {
    const wave = await this.waves.findOne({ where: { id, organization_id: orgId } });
    if (!wave) throw new NotFoundException('Wave not found');
    return wave;
  }

  // ---------------------------------------------------------------------
  // Locations and slotting
  // ---------------------------------------------------------------------

  async createLocation(actor: Actor, body: any): Promise<WmsLocation> {
    requireFields(body, ['barcode', 'zone', 'aisle', 'bay']);
    const barcode = requireString(body.barcode, 'barcode', { required: true, max: 100 });
    const location = this.locations.create({
      organization_id: actor.organization_id,
      barcode,
      zone: requireString(body.zone, 'zone', { required: true, max: 20 }),
      aisle: requireString(body.aisle, 'aisle', { required: true, max: 20 }),
      bay: requireString(body.bay, 'bay', { required: true, max: 20 }),
      level: requireString(body.level, 'level', { max: 20 }) || '1',
      warehouse_id: this.providedUuid(body.warehouse_id, 'warehouse_id') ? body.warehouse_id : null,
      location_type: requireEnum(
        body.location_type ?? 'storage',
        'location_type',
        WMS_LOCATION_TYPES,
      ),
      velocity_class: requireEnum(
        body.velocity_class ?? 'medium',
        'velocity_class',
        WMS_VELOCITY_CLASSES,
      ),
      status: requireEnum(body.status ?? 'active', 'status', WMS_LOCATION_STATUSES),
      max_weight_kg: this.round2(
        requireNumber(body.max_weight_kg ?? 0, 'max_weight_kg', { min: 0 }) ?? 0,
      ),
      max_volume_m3: this.round2(
        requireNumber(body.max_volume_m3 ?? 0, 'max_volume_m3', { min: 0 }) ?? 0,
      ),
      pick_sequence: requireNumber(body.pick_sequence ?? 0, 'pick_sequence', { min: 0 }) ?? 0,
      notes: requireString(body.notes, 'notes', { max: 2000 }) || '',
    });
    const saved = await this.locations.save(location);
    await this.writeAudit(actor, 'wms.location.created', 'wms_location', saved.id, {
      barcode: saved.barcode,
    });
    this.emit(actor.organization_id, 'wms.location.created', { id: saved.id });
    return saved;
  }

  async bulkCreateLocations(actor: Actor, rows: any[]): Promise<{ created: number; skipped: string[] }> {
    if (!Array.isArray(rows) || rows.length === 0) {
      throw new BadRequestException('rows must be a non-empty array');
    }
    if (rows.length > 500) throw new BadRequestException('A maximum of 500 locations can be imported');
    const existing = await this.locations
      .createQueryBuilder('loc')
      .select('loc.barcode', 'barcode')
      .where('loc.organization_id = :orgId', { orgId: actor.organization_id })
      .getRawMany();
    const known = new Set<string>(existing.map((row: { barcode: string }) => row.barcode));
    const seen = new Set<string>();
    const entities: WmsLocation[] = [];
    const skipped: string[] = [];
    for (const row of rows) {
      const barcode = requireString(row?.barcode, 'barcode', { required: true, max: 100 });
      if (known.has(barcode) || seen.has(barcode)) {
        skipped.push(barcode);
        continue;
      }
      seen.add(barcode);
      requireFields(row, ['zone', 'aisle', 'bay']);
      entities.push(
        this.locations.create({
          organization_id: actor.organization_id,
          barcode,
          zone: requireString(row.zone, 'zone', { required: true, max: 20 }),
          aisle: requireString(row.aisle, 'aisle', { required: true, max: 20 }),
          bay: requireString(row.bay, 'bay', { required: true, max: 20 }),
          level: requireString(row.level, 'level', { max: 20 }) || '1',
          location_type: requireEnum(row.location_type ?? 'storage', 'location_type', WMS_LOCATION_TYPES),
          velocity_class: requireEnum(row.velocity_class ?? 'medium', 'velocity_class', WMS_VELOCITY_CLASSES),
          status: requireEnum(row.status ?? 'active', 'status', WMS_LOCATION_STATUSES),
          max_weight_kg: this.round2(requireNumber(row.max_weight_kg ?? 0, 'max_weight_kg', { min: 0 }) ?? 0),
          max_volume_m3: this.round2(requireNumber(row.max_volume_m3 ?? 0, 'max_volume_m3', { min: 0 }) ?? 0),
          notes: requireString(row.notes, 'notes', { max: 2000 }) || '',
        }),
      );
    }
    if (entities.length > 0) {
      await this.dataSource.transaction(async (manager) => {
        await manager.getRepository(WmsLocation).save(entities);
      });
      await this.writeAudit(actor, 'wms.location.bulk_created', 'wms_location', actor.organization_id, {
        created: entities.length,
        skipped: skipped.length,
      });
      this.emit(actor.organization_id, 'wms.location.bulk_created', { created: entities.length });
    }
    return { created: entities.length, skipped };
  }

  async listLocations(
    orgId: string,
    filters: { warehouse_id?: string; zone?: string; status?: string; velocity_class?: string; q?: string } = {},
  ): Promise<WmsLocation[]> {
    const qb = this.locations
      .createQueryBuilder('loc')
      .where('loc.organization_id = :orgId', { orgId });
    if (filters.warehouse_id) qb.andWhere('loc.warehouse_id = :warehouseId', { warehouse_id: filters.warehouse_id });
    if (filters.zone) qb.andWhere('loc.zone = :zone', { zone: filters.zone });
    if (filters.status) qb.andWhere('loc.status = :status', { status: filters.status });
    if (filters.velocity_class) qb.andWhere('loc.velocity_class = :velocity', { velocity: filters.velocity_class });
    if (filters.q) qb.andWhere('(loc.barcode ILIKE :q OR loc.zone ILIKE :q)', { q: `%${filters.q}%` });
    return qb.orderBy('loc.zone', 'ASC').addOrderBy('loc.aisle', 'ASC').addOrderBy('loc.bay', 'ASC').getMany();
  }

  async updateLocation(actor: Actor, id: string, body: any): Promise<WmsLocation> {
    const location = await this.getLocation(actor.organization_id, id);
    const allowed: Array<keyof WmsLocation> = [
      'zone', 'aisle', 'bay', 'level', 'location_type', 'velocity_class', 'status',
      'max_weight_kg', 'max_volume_m3', 'pick_sequence', 'notes',
    ];
    for (const key of allowed) {
      if (body?.[key] === undefined) continue;
      (location as any)[key] = body[key];
    }
    location.status = requireEnum(location.status, 'status', WMS_LOCATION_STATUSES);
    location.velocity_class = requireEnum(location.velocity_class, 'velocity_class', WMS_VELOCITY_CLASSES);
    location.location_type = requireEnum(location.location_type, 'location_type', WMS_LOCATION_TYPES);
    const saved = await this.locations.save(location);
    await this.writeAudit(actor, 'wms.location.updated', 'wms_location', saved.id, {});
    this.emit(actor.organization_id, 'wms.location.updated', { id: saved.id });
    return saved;
  }

  async suggestSlotting(
    actor: Actor,
    body: any,
  ): Promise<{ sku: string; abc_class: string; suggestions: any[]; pack_aisle: number }> {
    requireFields(body, ['sku', 'category', 'daily_velocity', 'weight_kg', 'volume_m3']);
    const sku = requireString(body.sku, 'sku', { required: true, max: 100 });
    const category = requireString(body.category, 'category', { required: true, max: 120 });
    const dailyVelocity = requireNumber(body.daily_velocity, 'daily_velocity', { required: true, min: 0 });
    const weight = requireNumber(body.weight_kg, 'weight_kg', { required: true, min: 0 });
    const volume = requireNumber(body.volume_m3, 'volume_m3', { required: true, min: 0 });
    const packAisle = requireNumber(body.pack_aisle ?? 0, 'pack_aisle', { min: 0 }) ?? 0;
    const limit = requireNumber(body.limit ?? 10, 'limit', { min: 1, max: 50 }) ?? 10;
    const qb = this.locations
      .createQueryBuilder('loc')
      .where('loc.organization_id = :orgId', { orgId: actor.organization_id })
      .andWhere('loc.status = :status', { status: 'active' });
    if (this.providedUuid(body.warehouse_id, 'warehouse_id')) {
      qb.andWhere('loc.warehouse_id = :warehouseId', { warehouse_id: body.warehouse_id });
    }
    const locations = await qb.getMany();
    const ruleRows = await this.rules.find({
      where: { organization_id: actor.organization_id, is_active: true },
      order: { priority: 'ASC' },
    });
    const rule = ruleRows.find((candidate) => candidate.category === category || candidate.category === '*');
    const velocityClass: WmsVelocityClass =
      dailyVelocity >= 10 ? 'fast' : dailyVelocity >= 2 ? 'medium' : 'slow';
    const effectiveRule = rule
      ? { category: rule.category, velocity_class: rule.velocity_class, preferred_zone: rule.preferred_zone, max_weight_kg: rule.max_weight_kg, max_volume_m3: rule.max_volume_m3 }
      : { category, velocity_class: velocityClass, preferred_zone: velocityClass === 'fast' ? 'A' : velocityClass === 'medium' ? 'B' : 'C', max_weight_kg: Number.MAX_SAFE_INTEGER, max_volume_m3: Number.MAX_SAFE_INTEGER };
    const item = { weight_kg: weight, volume_m3: volume, category, daily_velocity: dailyVelocity };
    const scored = locations.map((location) => {
      const result = slottingScore(
        {
          id: location.id,
          code: location.barcode,
          zone: location.zone,
          aisle: location.aisle,
          bay: location.bay,
          level: location.level,
          max_weight_kg: Number(location.max_weight_kg),
          max_volume_m3: Number(location.max_volume_m3),
          current_units: 0,
          status: location.status,
        },
        effectiveRule,
        item,
        packAisle,
      );
      return { ...result, code: location.barcode, zone: location.zone, aisle: location.aisle, bay: location.bay };
    });
    scored.sort((a, b) => b.score - a.score || a.code.localeCompare(b.code));
    return {
      sku,
      abc_class: abcClassify([{ sku, annual_usage: dailyVelocity * 365 }])[sku],
      suggestions: scored.filter((entry) => entry.eligible).slice(0, limit),
      pack_aisle: packAisle,
    };
  }

  async createSlottingRule(actor: Actor, body: any): Promise<WmsSlottingRule> {
    requireFields(body, ['name', 'preferred_zone']);
    const entity = this.rules.create({
      organization_id: actor.organization_id,
      name: requireString(body.name, 'name', { required: true, max: 160 }),
      category: requireString(body.category ?? '*', 'category', { max: 120 }) || '*',
      velocity_class: requireEnum(body.velocity_class ?? 'medium', 'velocity_class', WMS_VELOCITY_CLASSES),
      preferred_zone: requireString(body.preferred_zone, 'preferred_zone', { required: true, max: 20 }),
      max_weight_kg: this.round2(requireNumber(body.max_weight_kg ?? 0, 'max_weight_kg', { min: 0 }) ?? 0),
      max_volume_m3: this.round2(requireNumber(body.max_volume_m3 ?? 0, 'max_volume_m3', { min: 0 }) ?? 0),
      priority: requireNumber(body.priority ?? 100, 'priority', { min: 0, max: 10000 }) ?? 100,
      is_active: body.is_active === undefined ? true : Boolean(body.is_active),
    });
    const saved = await this.rules.save(entity);
    await this.writeAudit(actor, 'wms.slotting_rule.created', 'wms_slotting_rule', saved.id, {});
    this.emit(actor.organization_id, 'wms.slotting_rule.created', { id: saved.id });
    return saved;
  }

  async listSlottingRules(orgId: string): Promise<WmsSlottingRule[]> {
    return this.rules.find({
      where: { organization_id: orgId },
      order: { priority: 'ASC', created_at: 'DESC' },
    });
  }

  // ---------------------------------------------------------------------
  // Waves, picking and packing
  // ---------------------------------------------------------------------

  async createWave(actor: Actor, body: any): Promise<WmsWave> {
    requireFields(body, ['order_refs']);
    if (!Array.isArray(body.order_refs) || body.order_refs.length === 0) {
      throw new BadRequestException('order_refs must be a non-empty array');
    }
    if (body.order_refs.length > 500) throw new BadRequestException('A wave can contain at most 500 orders');
    const refs = body.order_refs.map((ref: unknown) =>
      requireString(ref, 'order reference', { required: true, max: 160 }),
    );
    const wave = this.waves.create({
      organization_id: actor.organization_id,
      wave_number: await this.nextNumber('WV', actor.organization_id, this.waves, 'wave_number'),
      warehouse_id: this.providedUuid(body.warehouse_id, 'warehouse_id') ? body.warehouse_id : null,
      priority: requireEnum(body.priority ?? 'normal', 'priority', WMS_WAVE_PRIORITIES),
      status: 'draft',
      order_refs: refs,
      total_lines: refs.length,
      total_units: this.round2(requireNumber(body.total_units ?? 0, 'total_units', { min: 0 }) ?? 0),
      notes: requireString(body.notes, 'notes', { max: 2000 }) || '',
      created_by: actor.id || actor.user_id || null,
    });
    const saved = await this.waves.save(wave);
    await this.writeAudit(actor, 'wms.wave.created', 'wms_wave', saved.id, { orders: refs.length });
    this.emit(actor.organization_id, 'wms.wave.created', { id: saved.id });
    return saved;
  }

  async addPickTask(actor: Actor, waveId: string, body: any): Promise<WmsPickTask> {
    const wave = await this.getWave(actor.organization_id, waveId);
    if (wave.status !== 'draft') throw new ConflictException('Pick lines can only be added to a draft wave');
    requireFields(body, ['location_id', 'sku', 'quantity']);
    requireUuid(body.location_id, 'location_id');
    const location = await this.getLocation(actor.organization_id, body.location_id);
    const quantity = requireNumber(body.quantity, 'quantity', { required: true, min: 0 });
    const task = this.picks.create({
      organization_id: actor.organization_id,
      wave_id: wave.id,
      task_number: await this.nextNumber('PK', actor.organization_id, this.picks, 'task_number'),
      location_id: location.id,
      location_code: location.barcode,
      sku: requireString(body.sku, 'sku', { required: true, max: 100 }),
      product_name: requireString(body.product_name, 'product_name', { max: 240 }) || '',
      quantity: this.round2(quantity),
      aisle: location.aisle,
      bay: location.bay,
      level: location.level,
      status: 'pending',
      notes: requireString(body.notes, 'notes', { max: 1000 }) || '',
    });
    const saved = await this.picks.save(task);
    wave.total_lines += 1;
    wave.total_units = this.round2(Number(wave.total_units) + Number(saved.quantity));
    await this.waves.save(wave);
    await this.writeAudit(actor, 'wms.pick_task.created', 'wms_pick_task', saved.id, { wave_id: wave.id });
    this.emit(actor.organization_id, 'wms.pick_task.created', { id: saved.id, wave_id: wave.id });
    return saved;
  }

  async releaseWave(
    actor: Actor,
    waveId: string,
    body: any,
  ): Promise<{ wave: WmsWave; tasks: WmsPickTask[]; feasibility: any }> {
    const wave = await this.getWave(actor.organization_id, waveId);
    if (wave.status !== 'draft') throw new ConflictException('Only a draft wave can be released');
    const tasks = await this.picks.find({ where: { organization_id: actor.organization_id, wave_id: wave.id } });
    if (tasks.length === 0) throw new BadRequestException('A wave needs at least one pick line before release');
    const pickers = Array.isArray(body?.pickers)
      ? body.pickers.map((name: unknown) => requireString(name, 'picker', { required: true, max: 160 }))
      : [];
    const feasibility = waveFeasibility(
      tasks.map((task) => ({ aisle: task.aisle, status: task.status })),
      pickers.length || 1,
      requireNumber(body?.available_minutes ?? 480, 'available_minutes', { min: 1, max: 1440 }) ?? 480,
    );
    const sequenced = sequencePickPath(tasks);
    const assigned = sequenced.map((task, index) => {
      const original = tasks.find((entry) => entry.id === task.id);
      original.sequence = task.sequence;
      original.assigned_to = pickers.length > 0 ? pickers[index % pickers.length] : '';
      original.status = original.assigned_to ? 'assigned' : 'pending';
      return original;
    });
    const saved = await this.dataSource.transaction(async (manager) => {
      const savedTasks = await manager.getRepository(WmsPickTask).save(assigned);
      wave.status = 'released';
      wave.assigned_pickers = pickers;
      wave.released_at = new Date();
      const savedWave = await manager.getRepository(WmsWave).save(wave);
      return { savedWave, savedTasks };
    });
    await this.writeAudit(actor, 'wms.wave.released', 'wms_wave', wave.id, {
      lines: tasks.length,
      feasibility,
    });
    this.emit(actor.organization_id, 'wms.wave.released', { id: wave.id });
    return { wave: saved.savedWave, tasks: saved.savedTasks, feasibility };
  }

  async assignWavePickers(actor: Actor, waveId: string, body: any): Promise<WmsPickTask[]> {
    const wave = await this.getWave(actor.organization_id, waveId);
    if (!['released', 'picking'].includes(wave.status)) {
      throw new ConflictException('Only an active wave can be assigned');
    }
    requireFields(body, ['pickers']);
    if (!Array.isArray(body.pickers) || body.pickers.length === 0) {
      throw new BadRequestException('pickers must be a non-empty array');
    }
    const pickers = body.pickers.map((name: unknown) =>
      requireString(name, 'picker', { required: true, max: 160 }),
    );
    const tasks = await this.picks.find({
      where: { organization_id: actor.organization_id, wave_id: wave.id, status: 'pending' },
      order: { sequence: 'ASC' },
    });
    tasks.forEach((task, index) => {
      task.assigned_to = pickers[index % pickers.length];
      task.status = 'assigned';
    });
    const saved = await this.dataSource.transaction(async (manager) => {
      const rows = await manager.getRepository(WmsPickTask).save(tasks);
      wave.assigned_pickers = pickers;
      if (wave.status === 'released') wave.status = 'picking';
      await manager.getRepository(WmsWave).save(wave);
      return rows;
    });
    await this.writeAudit(actor, 'wms.wave.pickers_assigned', 'wms_wave', wave.id, {
      pickers,
      tasks: saved.length,
    });
    this.emit(actor.organization_id, 'wms.wave.pickers_assigned', { id: wave.id });
    return saved;
  }

  async recordPick(actor: Actor, taskId: string, body: any): Promise<{ task: WmsPickTask; wave: WmsWave }> {
    const task = await this.picks.findOne({
      where: { id: taskId, organization_id: actor.organization_id },
    });
    if (!task) throw new NotFoundException('Pick task not found');
    if (!['pending', 'assigned'].includes(task.status)) {
      throw new ConflictException('This pick line has already been closed');
    }
    requireFields(body, ['picked_quantity']);
    const picked = requireNumber(body.picked_quantity, 'picked_quantity', { required: true, min: 0 });
    if (picked > Number(task.quantity)) {
      throw new BadRequestException('Picked quantity cannot exceed the ordered quantity');
    }
    const requested = requireEnum(body.status ?? (picked === Number(task.quantity) ? 'picked' : 'short'), 'status', ['picked', 'short', 'skipped'] as const);
    task.picked_quantity = this.round2(picked);
    task.status = requested;
    task.picked_at = new Date();
    task.notes = requireString(body.notes, 'notes', { max: 1000 }) || task.notes;
    const result = await this.dataSource.transaction(async (manager) => {
      const savedTask = await manager.getRepository(WmsPickTask).save(task);
      const wave = await manager.getRepository(WmsWave).findOne({ where: { id: task.wave_id } });
      if (!wave) throw new NotFoundException('Wave not found');
      wave.picked_lines = await manager.getRepository(WmsPickTask).count({
        where: { wave_id: wave.id, status: 'picked' },
      });
      wave.short_lines = await manager.getRepository(WmsPickTask).count({
        where: { wave_id: wave.id, status: 'short' },
      });
      const open = await manager.getRepository(WmsPickTask).count({
        where: { wave_id: wave.id },
      });
      if (wave.status === 'released') wave.status = 'picking';
      if (wave.picked_lines + wave.short_lines >= open) {
        wave.status = 'completed';
        wave.completed_at = new Date();
      }
      const savedWave = await manager.getRepository(WmsWave).save(wave);
      return { task: savedTask, wave: savedWave };
    });
    await this.writeAudit(actor, 'wms.pick_task.recorded', 'wms_pick_task', task.id, {
      picked_quantity: task.picked_quantity,
      status: task.status,
    });
    this.emit(actor.organization_id, 'wms.pick_task.recorded', { id: task.id, wave_id: task.wave_id });
    return result;
  }

  async listWaves(
    orgId: string,
    filters: { status?: string; priority?: string; q?: string } = {},
  ): Promise<WmsWave[]> {
    const qb = this.waves.createQueryBuilder('wave').where('wave.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('wave.status = :status', { status: filters.status });
    if (filters.priority) qb.andWhere('wave.priority = :priority', { priority: filters.priority });
    if (filters.q) qb.andWhere('wave.wave_number ILIKE :q', { q: `%${filters.q}%` });
    return qb.orderBy('wave.created_at', 'DESC').getMany();
  }

  async getWaveDetail(orgId: string, id: string): Promise<{
    wave: WmsWave;
    picks: WmsPickTask[];
    packs: WmsPackTask[];
  }> {
    const wave = await this.getWave(orgId, id);
    const [picks, packs] = await Promise.all([
      this.picks.find({ where: { organization_id: orgId, wave_id: wave.id }, order: { sequence: 'ASC' } }),
      this.packs.find({ where: { organization_id: orgId, wave_id: wave.id }, order: { created_at: 'DESC' } }),
    ]);
    return { wave, picks, packs };
  }

  async createPackTask(actor: Actor, body: any): Promise<WmsPackTask> {
    requireFields(body, ['order_ref', 'items']);
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new BadRequestException('items must be a non-empty array');
    }
    const items = body.items.map((raw: any) => {
      requireFields(raw, ['sku', 'quantity']);
      return {
        sku: requireString(raw.sku, 'sku', { required: true, max: 100 }),
        name: requireString(raw.name, 'name', { max: 240 }) || '',
        quantity: this.round2(requireNumber(raw.quantity, 'quantity', { required: true, min: 0 })),
        location_code: requireString(raw.location_code, 'location_code', { max: 100 }) || '',
      };
    });
    const waveId = this.providedUuid(body.wave_id, 'wave_id') ? body.wave_id : null;
    if (waveId) await this.getWave(actor.organization_id, waveId);
    const task = this.packs.create({
      organization_id: actor.organization_id,
      wave_id: waveId,
      pack_number: await this.nextNumber('PA', actor.organization_id, this.packs, 'pack_number'),
      order_ref: requireString(body.order_ref, 'order_ref', { required: true, max: 160 }),
      items,
      carton_count: requireNumber(body.carton_count ?? 1, 'carton_count', { min: 1, max: 1000 }) ?? 1,
      gross_weight_kg: this.round2(requireNumber(body.gross_weight_kg ?? 0, 'gross_weight_kg', { min: 0 }) ?? 0),
      status: 'pending',
    });
    const saved = await this.packs.save(task);
    await this.writeAudit(actor, 'wms.pack_task.created', 'wms_pack_task', saved.id, {
      lines: items.length,
    });
    this.emit(actor.organization_id, 'wms.pack_task.created', { id: saved.id });
    return saved;
  }

  async transitionPack(actor: Actor, id: string, status: string): Promise<WmsPackTask> {
    const task = await this.packs.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!task) throw new NotFoundException('Pack task not found');
    const next = requireEnum(status, 'status', WMS_PACK_STATUSES);
    const allowed: Record<string, string[]> = { pending: ['packed', 'cancelled'], packed: ['shipped'], shipped: [], cancelled: [] };
    if (!allowed[task.status]?.includes(next)) {
      throw new ConflictException(`Cannot move pack task from ${task.status} to ${next}`);
    }
    task.status = next;
    if (next === 'packed') {
      task.packed_at = new Date();
      task.packed_by = actor.id || actor.user_id || '';
    }
    const saved = await this.packs.save(task);
    await this.writeAudit(actor, 'wms.pack_task.transitioned', 'wms_pack_task', saved.id, { status: next });
    this.emit(actor.organization_id, 'wms.pack_task.transitioned', { id: saved.id, status: next });
    return saved;
  }

  async listPackTasks(orgId: string, status?: WmsPackStatus): Promise<WmsPackTask[]> {
    return this.packs.find({
      where: status
        ? { organization_id: orgId, status }
        : { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  // ---------------------------------------------------------------------
  // Putaway, cycle counts, stock
  // ---------------------------------------------------------------------

  async suggestPutaway(actor: Actor, body: any): Promise<{
    task: WmsPutawayTask | null;
    ranked: Array<{ location_id: string; code: string; score: number; eligible: boolean }>;
  }> {
    requireFields(body, ['sku', 'quantity', 'weight_kg', 'volume_m3', 'category', 'daily_velocity']);
    const qb = this.locations
      .createQueryBuilder('loc')
      .where('loc.organization_id = :orgId', { orgId: actor.organization_id })
      .andWhere('loc.status = :status', { status: 'active' });
    if (this.providedUuid(body.warehouse_id, 'warehouse_id')) {
      qb.andWhere('loc.warehouse_id = :warehouseId', { warehouse_id: body.warehouse_id });
    }
    const candidates = await qb.getMany();
    const item = {
      weight_kg: requireNumber(body.weight_kg, 'weight_kg', { required: true, min: 0 }),
      volume_m3: requireNumber(body.volume_m3, 'volume_m3', { required: true, min: 0 }),
      category: requireString(body.category, 'category', { required: true, max: 120 }),
      daily_velocity: requireNumber(body.daily_velocity, 'daily_velocity', { required: true, min: 0 }),
    };
    const ranked = candidates
      .map((location) =>
        putawayScore(
          {
            id: location.id,
            code: location.barcode,
            zone: location.zone,
            aisle: location.aisle,
            bay: location.bay,
            level: location.level,
            max_weight_kg: Number(location.max_weight_kg),
            max_volume_m3: Number(location.max_volume_m3),
            current_units: 0,
            status: location.status,
          },
          item,
        ),
      )
      .map((entry) => ({
        location_id: entry.location_id,
        code: candidates.find((candidate) => candidate.id === entry.location_id)?.barcode || '',
        score: entry.score,
        eligible: entry.eligible,
      }))
      .sort((a, b) => b.score - a.score || a.code.localeCompare(b.code));
    const best = ranked.find((entry) => entry.eligible);
    if (!best) return { task: null, ranked: ranked.slice(0, 20) };
    requireFields(body, ['inbound_ref']);
    const task = this.putaways.create({
      organization_id: actor.organization_id,
      putaway_number: await this.nextNumber('PU', actor.organization_id, this.putaways, 'putaway_number'),
      warehouse_id: this.providedUuid(body.warehouse_id, 'warehouse_id') ? body.warehouse_id : null,
      inbound_ref: requireString(body.inbound_ref, 'inbound_ref', { required: true, max: 160 }),
      sku: requireString(body.sku, 'sku', { required: true, max: 100 }),
      quantity: this.round2(requireNumber(body.quantity, 'quantity', { required: true, min: 0 })),
      source_location: requireString(body.source_location, 'source_location', { max: 100 }) || 'DOCK',
      suggested_location_id: best.location_id,
      suggested_location_code: best.code,
      status: 'pending',
    });
    const saved = await this.putaways.save(task);
    await this.writeAudit(actor, 'wms.putaway.suggested', 'wms_putaway_task', saved.id, {
      score: best.score,
    });
    this.emit(actor.organization_id, 'wms.putaway.suggested', { id: saved.id });
    return { task: saved, ranked: ranked.slice(0, 20) };
  }

  async listPutaways(orgId: string, status?: string): Promise<WmsPutawayTask[]> {
    return this.putaways.find({
      where: status
        ? { organization_id: orgId, status: status as any }
        : { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
  }

  async completePutaway(actor: Actor, id: string, body: any): Promise<WmsPutawayTask> {
    const task = await this.putaways.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!task) throw new NotFoundException('Putaway task not found');
    if (task.status === 'completed' || task.status === 'cancelled') {
      throw new ConflictException('This putaway task is already closed');
    }
    let locationId = task.suggested_location_id;
    let locationCode = task.suggested_location_code;
    if (this.providedUuid(body?.actual_location_id, 'actual_location_id')) {
      const location = await this.getLocation(actor.organization_id, body.actual_location_id);
      locationId = location.id;
      locationCode = location.barcode;
    }
    if (!locationId) throw new BadRequestException('A destination location is required');
    await this.dataSource.transaction(async (manager) => {
      const stockRepo = manager.getRepository(WmsLocationStock);
      let stock = await stockRepo.findOne({
        where: {
          organization_id: actor.organization_id,
          location_id: locationId,
          sku: task.sku,
        },
      });
      if (!stock) {
        stock = stockRepo.create({
          organization_id: actor.organization_id,
          location_id: locationId,
          location_code: locationCode,
          sku: task.sku,
          lot_number: requireString(body?.lot_number, 'lot_number', { max: 100 }) || 'DEFAULT',
          quantity: 0,
          reserved: 0,
        });
      }
      stock.quantity = this.round2(Number(stock.quantity) + Number(task.quantity));
      await stockRepo.save(stock);
      task.actual_location_id = locationId;
      task.status = 'completed';
      task.completed_at = new Date();
      task.assigned_to = requireString(body?.assigned_to, 'assigned_to', { max: 160 }) || task.assigned_to;
      task.notes = requireString(body?.notes, 'notes', { max: 1000 }) || task.notes;
      await manager.getRepository(WmsPutawayTask).save(task);
    });
    await this.writeAudit(actor, 'wms.putaway.completed', 'wms_putaway_task', task.id, {
      location_id: locationId,
      quantity: task.quantity,
    });
    this.emit(actor.organization_id, 'wms.putaway.completed', { id: task.id });
    return task;
  }

  async generateCycleCounts(actor: Actor, body: any): Promise<{ created: number; counts: WmsCycleCount[] }> {
    const qb = this.locations
      .createQueryBuilder('loc')
      .where('loc.organization_id = :orgId', { orgId: actor.organization_id })
      .andWhere('loc.status = :status', { status: 'active' });
    if (this.providedUuid(body?.warehouse_id, 'warehouse_id')) {
      qb.andWhere('loc.warehouse_id = :warehouseId', { warehouse_id: body.warehouse_id });
    }
    const locations = await qb.getMany();
    const sampled = cycleCountSample(
      locations.map((location) => ({
        id: location.id,
        velocity_class: location.velocity_class,
      })),
      {
        medium: requireNumber(body?.medium_limit ?? 50, 'medium_limit', { min: 1, max: 500 }) ?? 50,
        slow: requireNumber(body?.slow_limit ?? 25, 'slow_limit', { min: 1, max: 500 }) ?? 25,
      },
    );
    if (sampled.length === 0) throw new BadRequestException('No active locations available for cycle counting');
    const stockRows = await this.stocks
      .createQueryBuilder('stock')
      .select('stock.location_id', 'location_id')
      .addSelect('SUM(stock.quantity)', 'quantity')
      .where('stock.organization_id = :orgId', { orgId: actor.organization_id })
      .groupBy('stock.location_id')
      .getRawMany();
    const byLocation = new Map<string, number>(
      stockRows.map((row: { location_id: string; quantity: string }) => [row.location_id, Number(row.quantity)]),
    );
    const blind = body?.blind === undefined ? true : Boolean(body.blind);
    const countPrefix = await this.nextNumber('CC', actor.organization_id, this.counts, 'count_number');
    const sequenceBase = Number(countPrefix.slice(-4));
    const entities = sampled.map((locationId, index) => {
      const location = locations.find((candidate) => candidate.id === locationId);
      return this.counts.create({
        organization_id: actor.organization_id,
        count_number: `${countPrefix.slice(0, -4)}${String(sequenceBase + index).padStart(4, '0')}`,
        warehouse_id: body?.warehouse_id || null,
        location_id: locationId,
        location_code: location?.barcode || '',
        sku: '',
        expected_quantity: this.round2(byLocation.get(locationId) ?? 0),
        counted_quantity: 0,
        variance: 0,
        blind,
        status: 'scheduled',
      });
    });
    const saved = await this.dataSource.transaction(async (manager) => {
      return manager.getRepository(WmsCycleCount).save(entities);
    });
    await this.writeAudit(actor, 'wms.cycle_counts.generated', 'wms_cycle_count', actor.organization_id, {
      created: saved.length,
      blind,
    });
    this.emit(actor.organization_id, 'wms.cycle_counts.generated', { created: saved.length });
    return { created: saved.length, counts: saved.map((count) => this.sanitizeCount(count)) };
  }

  private sanitizeCount(count: WmsCycleCount): WmsCycleCount {
    if (count.blind && count.status !== 'reconciled') {
      return { ...count, expected_quantity: 0 } as WmsCycleCount;
    }
    return count;
  }

  async startCount(actor: Actor, id: string, body: any): Promise<WmsCycleCount> {
    const count = await this.counts.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!count) throw new NotFoundException('Cycle count not found');
    if (count.status !== 'scheduled') throw new ConflictException('Only a scheduled count can be started');
    count.status = 'in_progress';
    count.assigned_to = requireString(body?.assigned_to, 'assigned_to', { required: true, max: 160 });
    const saved = await this.counts.save(count);
    await this.writeAudit(actor, 'wms.cycle_count.started', 'wms_cycle_count', saved.id, {});
    this.emit(actor.organization_id, 'wms.cycle_count.started', { id: saved.id });
    return this.sanitizeCount(saved);
  }

  async submitCount(actor: Actor, id: string, body: any): Promise<{ count: WmsCycleCount; variance_status: string }> {
    const count = await this.counts.findOne({ where: { id, organization_id: actor.organization_id } });
    if (!count) throw new NotFoundException('Cycle count not found');
    if (count.status !== 'in_progress') throw new ConflictException('Only an in-progress count can be submitted');
    requireFields(body, ['counted_quantity']);
    const counted = requireNumber(body.counted_quantity, 'counted_quantity', { required: true, min: 0 });
    const tolerance = requireNumber(body.tolerance_percent ?? 2, 'tolerance_percent', { min: 0, max: 100 }) ?? 2;
    count.counted_quantity = this.round2(counted);
    count.variance = this.round2(Number(count.counted_quantity) - Number(count.expected_quantity));
    count.status = 'reconciled';
    count.reconciled_at = new Date();
    count.notes = requireString(body?.notes, 'notes', { max: 1000 }) || count.notes;
    const variance = varianceStatus(Number(count.expected_quantity), Number(count.counted_quantity), tolerance);
    const saved = await this.dataSource.transaction(async (manager) => {
      const savedCount = await manager.getRepository(WmsCycleCount).save(count);
      if (variance !== 'match' && body?.adjust_stock === true) {
        const stock = await manager.getRepository(WmsLocationStock).findOne({
          where: { organization_id: actor.organization_id, location_id: count.location_id, sku: count.sku },
        });
        if (stock) {
          stock.quantity = this.round2(Number(count.counted_quantity));
          await manager.getRepository(WmsLocationStock).save(stock);
        }
      }
      return savedCount;
    });
    await this.writeAudit(actor, 'wms.cycle_count.reconciled', 'wms_cycle_count', saved.id, {
      variance: count.variance,
      variance_status: variance,
    });
    this.emit(actor.organization_id, 'wms.cycle_count.reconciled', { id: saved.id, variance });
    return { count: this.sanitizeCount(saved), variance_status: variance };
  }

  async listCounts(orgId: string, status?: string): Promise<WmsCycleCount[]> {
    const rows = await this.counts.find({
      where: status
        ? { organization_id: orgId, status: status as any }
        : { organization_id: orgId },
      order: { created_at: 'DESC' },
    });
    return rows.map((row) => this.sanitizeCount(row));
  }

  async adjustStock(actor: Actor, body: any): Promise<WmsLocationStock> {
    requireFields(body, ['location_id', 'sku', 'quantity_delta']);
    requireUuid(body.location_id, 'location_id');
    const location = await this.getLocation(actor.organization_id, body.location_id);
    const delta = requireNumber(body.quantity_delta, 'quantity_delta', { required: true });
    const lot = requireString(body.lot_number ?? 'DEFAULT', 'lot_number', { max: 100 }) || 'DEFAULT';
    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(WmsLocationStock);
      let stock = await repo.findOne({
        where: { organization_id: actor.organization_id, location_id: location.id, sku: body.sku, lot_number: lot },
      });
      if (!stock) {
        stock = repo.create({
          organization_id: actor.organization_id,
          location_id: location.id,
          location_code: location.barcode,
          sku: requireString(body.sku, 'sku', { required: true, max: 100 }),
          lot_number: lot,
          quantity: 0,
          reserved: 0,
        });
      }
      const next = this.round2(Number(stock.quantity) + delta);
      if (next < 0) throw new BadRequestException('Stock cannot become negative');
      stock.quantity = next;
      return repo.save(stock);
    });
    await this.writeAudit(actor, 'wms.stock.adjusted', 'wms_location_stock', saved.id, {
      delta,
      reason: requireString(body?.reason, 'reason', { max: 300 }) || 'manual adjustment',
    });
    this.emit(actor.organization_id, 'wms.stock.adjusted', { id: saved.id, delta });
    return saved;
  }

  async listStock(orgId: string, locationId?: string, sku?: string): Promise<WmsLocationStock[]> {
    const qb = this.stocks.createQueryBuilder('stock').where('stock.organization_id = :orgId', { orgId });
    if (locationId) qb.andWhere('stock.location_id = :locationId', { locationId });
    if (sku) qb.andWhere('stock.sku = :sku', { sku });
    return qb.orderBy('stock.sku', 'ASC').getMany();
  }

  // ---------------------------------------------------------------------
  // Dock appointments
  // ---------------------------------------------------------------------

  async createAppointment(actor: Actor, body: any): Promise<WmsDockAppointment> {
    requireFields(body, ['dock_code', 'scheduled_start', 'scheduled_end']);
    const start = requireDateValue(body.scheduled_start, 'scheduled_start');
    const end = requireDateValue(body.scheduled_end, 'scheduled_end');
    if (end <= start) throw new BadRequestException('scheduled_end must be after scheduled_start');
    const dock = requireString(body.dock_code, 'dock_code', { required: true, max: 40 });
    const conflict = await this.appointments
      .createQueryBuilder('appt')
      .where('appt.organization_id = :orgId', { orgId: actor.organization_id })
      .andWhere('appt.dock_code = :dock', { dock })
      .andWhere('appt.status NOT IN (:...closed)', { closed: ['completed', 'cancelled', 'no_show'] })
      .andWhere('appt.scheduled_start < :end', { end })
      .andWhere('appt.scheduled_end > :start', { start })
      .getOne();
    if (conflict) throw new ConflictException('This dock is already booked for the requested window');
    const appointment = this.appointments.create({
      organization_id: actor.organization_id,
      appointment_number: await this.nextNumber('DA', actor.organization_id, this.appointments, 'appointment_number'),
      warehouse_id: this.providedUuid(body.warehouse_id, 'warehouse_id') ? body.warehouse_id : null,
      dock_code: dock,
      direction: requireEnum(body.direction ?? 'inbound', 'direction', WMS_APPOINTMENT_DIRECTIONS),
      carrier_name: requireString(body.carrier_name, 'carrier_name', { max: 160 }) || '',
      vehicle_number: requireString(body.vehicle_number, 'vehicle_number', { max: 60 }) || '',
      driver_name: requireString(body.driver_name, 'driver_name', { max: 160 }) || '',
      scheduled_start: start,
      scheduled_end: end,
      status: 'scheduled',
      notes: requireString(body.notes, 'notes', { max: 1000 }) || '',
    });
    const saved = await this.appointments.save(appointment);
    await this.writeAudit(actor, 'wms.appointment.created', 'wms_dock_appointment', saved.id, {
      dock,
      start: start.toISOString(),
    });
    this.emit(actor.organization_id, 'wms.appointment.created', { id: saved.id });
    return saved;
  }

  async transitionAppointment(actor: Actor, id: string, status: string): Promise<WmsDockAppointment> {
    const appointment = await this.appointments.findOne({
      where: { id, organization_id: actor.organization_id },
    });
    if (!appointment) throw new NotFoundException('Dock appointment not found');
    const next = requireEnum(status, 'status', WMS_APPOINTMENT_STATUSES);
    if (!APPOINTMENT_TRANSITIONS[appointment.status]?.includes(next)) {
      throw new ConflictException(`Cannot move appointment from ${appointment.status} to ${next}`);
    }
    appointment.status = next;
    const saved = await this.appointments.save(appointment);
    await this.writeAudit(actor, 'wms.appointment.transitioned', 'wms_dock_appointment', saved.id, {
      status: next,
    });
    this.emit(actor.organization_id, 'wms.appointment.transitioned', { id: saved.id, status: next });
    return saved;
  }

  async listAppointments(
    orgId: string,
    filters: { status?: string; direction?: string; from?: string; to?: string } = {},
  ): Promise<WmsDockAppointment[]> {
    const qb = this.appointments
      .createQueryBuilder('appt')
      .where('appt.organization_id = :orgId', { orgId });
    if (filters.status) qb.andWhere('appt.status = :status', { status: filters.status });
    if (filters.direction) qb.andWhere('appt.direction = :direction', { direction: filters.direction });
    if (filters.from) qb.andWhere('appt.scheduled_start >= :from', { from: optionalDate(filters.from, 'from') });
    if (filters.to) qb.andWhere('appt.scheduled_end <= :to', { to: optionalDate(filters.to, 'to') });
    return qb.orderBy('appt.scheduled_start', 'ASC').getMany();
  }

  // ---------------------------------------------------------------------
  // Summary and export
  // ---------------------------------------------------------------------

  async getSummary(orgId: string): Promise<Record<string, unknown>> {
    const [locations, waves, picks, packs, putaways, counts, appointments] = await Promise.all([
      this.locations.find({ where: { organization_id: orgId } }),
      this.waves.find({ where: { organization_id: orgId } }),
      this.picks.find({ where: { organization_id: orgId } }),
      this.packs.find({ where: { organization_id: orgId } }),
      this.putaways.find({ where: { organization_id: orgId } }),
      this.counts.find({ where: { organization_id: orgId } }),
      this.appointments.find({ where: { organization_id: orgId } }),
    ]);
    const byStatus = (rows: Array<{ status: string }>) =>
      rows.reduce<Record<string, number>>((acc, row) => {
        acc[row.status] = (acc[row.status] || 0) + 1;
        return acc;
      }, {});
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today.getTime() + 86_400_000);
    const capacity = locations.reduce((sum, location) => sum + Number(location.max_volume_m3), 0);
    const used = locations.reduce(
      (sum, location) => sum + Math.min(Number(location.max_volume_m3), Number(location.max_weight_kg) / 100),
      0,
    );
    return {
      locations: locations.length,
      active_locations: locations.filter((location) => location.status === 'active').length,
      blocked_locations: locations.filter((location) => location.status === 'blocked').length,
      waves: waves.length,
      wave_status: byStatus(waves),
      open_picks: picks.filter((pick) => ['pending', 'assigned'].includes(pick.status)).length,
      short_picks: picks.filter((pick) => pick.status === 'short').length,
      pick_status: byStatus(picks),
      packs: packs.length,
      pack_status: byStatus(packs),
      open_putaways: putaways.filter((task) => ['pending', 'assigned'].includes(task.status)).length,
      pending_counts: counts.filter((count) => ['scheduled', 'in_progress'].includes(count.status)).length,
      unread_counts: counts.filter((count) => count.blind && count.status !== 'reconciled').length,
      appointments_today: appointments.filter(
        (appointment) => appointment.scheduled_start >= today && appointment.scheduled_start < tomorrow,
      ).length,
      appointment_status: byStatus(appointments),
      capacity_m3: this.round2(capacity),
      indicative_used_m3: this.round2(used),
    };
  }

  async exportWavesCsv(orgId: string, status?: string): Promise<string> {
    const waves = await this.listWaves(orgId, status ? { status } : {});
    const escape = (value: unknown) => {
      const text = value === null || value === undefined ? '' : String(value);
      return `"${text.replace(/"/g, '""')}"`;
    };
    const header = ['wave_number', 'warehouse_id', 'priority', 'status', 'orders', 'total_lines', 'total_units', 'picked_lines', 'short_lines', 'released_at', 'created_at'];
    const rows = waves.map((wave) =>
      [
        wave.wave_number,
        wave.warehouse_id,
        wave.priority,
        wave.status,
        wave.order_refs.length,
        wave.total_lines,
        wave.total_units,
        wave.picked_lines,
        wave.short_lines,
        wave.released_at?.toISOString() || '',
        wave.created_at?.toISOString() || '',
      ]
        .map(escape)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  }
}

function requireDateValue(value: unknown, field: string): Date {
  const date = optionalDate(value, field);
  if (!date) throw new BadRequestException(`${field} is required`);
  return date;
}
