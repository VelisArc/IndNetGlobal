import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  parseBoundedInt,
  pickDefined,
  requireDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';
import {
  APPOINTMENT_DIRECTIONS,
  APPOINTMENT_PRIORITIES,
  APPOINTMENT_STATUSES,
  AppointmentDirection,
  AppointmentPriority,
  AppointmentStatus,
  CHECK_IN_DIRECTIONS,
  CHECK_IN_STATUSES,
  CheckInDirection,
  CheckInStatus,
  DETENTION_STATUSES,
  DOCK_DOOR_STATUSES,
  DOCK_DOOR_TYPES,
  DockAppointment,
  DockDoor,
  DockDoorStatus,
  DockDoorType,
  DetentionEvent,
  DetentionStatus,
  YARD_MOVE_STATUSES,
  YARD_MOVE_TYPES,
  YARD_SPOT_STATUSES,
  YARD_SPOT_TYPES,
  YardCheckIn,
  YardMove,
  YardMoveStatus,
  YardMoveType,
  YardSpot,
  YardSpotStatus,
  YardSpotType,
} from './entities';
import {
  appointmentSlotFit,
  averageDwell,
  DWELL_BUCKETS,
  detentionCharge,
  detentionExposure,
  DwellBucket,
  doorUtilization,
  dwellBucket,
  dwellMinutes,
  freeTimeRemaining,
  noShowRate,
  round2,
  yardOccupancy,
} from './yard-dock-math.util';

const MAX_ROWS = 500;
const CURRENCY_RE = /^[A-Z]{3}$/;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
const APPOINTMENT_PREFIX = 'APT';
const CHECK_IN_PREFIX = 'YC';
const MOVE_PREFIX = 'YM';
const DETENTION_PREFIX = 'DT';

const DOOR_TRANSITIONS: Record<DockDoorStatus, DockDoorStatus[]> = {
  available: ['occupied', 'maintenance', 'blocked'],
  occupied: ['available', 'maintenance', 'blocked'],
  maintenance: ['available', 'blocked'],
  blocked: ['available', 'maintenance'],
};

const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  requested: ['confirmed', 'cancelled', 'rescheduled'],
  confirmed: ['checked_in', 'at_door', 'completed', 'no_show', 'cancelled', 'rescheduled'],
  checked_in: ['at_door', 'completed', 'cancelled', 'rescheduled'],
  at_door: ['completed', 'cancelled', 'rescheduled'],
  completed: [],
  no_show: [],
  cancelled: [],
  rescheduled: [],
};

const CHECK_IN_TRANSITIONS: Record<CheckInStatus, CheckInStatus[]> = {
  waiting: ['checked_in', 'departed', 'rejected'],
  checked_in: ['moved', 'at_door', 'loading', 'unloading', 'departed', 'rejected'],
  moved: ['at_door', 'loading', 'unloading', 'departed', 'rejected'],
  at_door: ['loading', 'unloading', 'departed', 'rejected'],
  loading: ['departed', 'rejected'],
  unloading: ['departed', 'rejected'],
  departed: [],
  rejected: [],
};

const SPOT_TRANSITIONS: Record<YardSpotStatus, YardSpotStatus[]> = {
  empty: ['occupied', 'reserved', 'blocked', 'maintenance'],
  occupied: ['empty', 'blocked', 'maintenance'],
  reserved: ['occupied', 'empty', 'blocked', 'maintenance'],
  blocked: ['empty', 'maintenance'],
  maintenance: ['empty', 'blocked'],
};

const MOVE_TRANSITIONS: Record<YardMoveStatus, YardMoveStatus[]> = {
  queued: ['assigned', 'cancelled'],
  assigned: ['in_progress', 'cancelled'],
  in_progress: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};

const DETENTION_TRANSITIONS: Record<DetentionStatus, DetentionStatus[]> = {
  pending: ['approved', 'waived', 'disputed'],
  approved: ['invoiced', 'waived', 'disputed'],
  invoiced: ['paid', 'disputed', 'waived'],
  disputed: ['approved', 'waived'],
  waived: [],
  paid: [],
};

const DWELL_ORDER: DwellBucket[] = DWELL_BUCKETS;

export interface YardActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Yard & dock scheduling engine: doors, dock appointments, trailer check-ins,
 * yard spot occupancy, jockey moves and detention exposure. Every read and
 * write is scoped to the caller's organisation.
 */
@Injectable()
export class YardDockService {
  private readonly logger = new Logger(YardDockService.name);

  constructor(
    @InjectRepository(DockDoor)
    private readonly doors: Repository<DockDoor>,
    @InjectRepository(DockAppointment)
    private readonly appointments: Repository<DockAppointment>,
    @InjectRepository(YardSpot)
    private readonly spots: Repository<YardSpot>,
    @InjectRepository(YardCheckIn)
    private readonly checkIns: Repository<YardCheckIn>,
    @InjectRepository(YardMove)
    private readonly moves: Repository<YardMove>,
    @InjectRepository(DetentionEvent)
    private readonly detentions: Repository<DetentionEvent>,
    private readonly audit: AuditService,
    private readonly dataSource: DataSource,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------- internals

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = this.today().replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Yard event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: YardActor,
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
      this.logger.warn(`Yard audit ${action} failed: ${String(error)}`);
    }
  }

  private requireTimestamp(value: unknown, field: string): Date {
    return requireDate(value, field);
  }

  private requireCurrency(value: unknown, field: string): string {
    const currency = requireString(value, field, { required: true, max: 3 })!.toUpperCase();
    if (!CURRENCY_RE.test(currency)) {
      throw new BadRequestException(`${field} must be a 3-letter code`);
    }
    return currency;
  }

  private async doorOrFail(org: string, id: string): Promise<DockDoor> {
    requireUuid(id, 'door_id');
    const door = await this.doors.findOne({
      where: { id, organization_id: org },
    });
    if (!door) throw new NotFoundException('Dock door not found');
    return door;
  }

  private async appointmentOrFail(org: string, id: string): Promise<DockAppointment> {
    requireUuid(id, 'appointment_id');
    const row = await this.appointments.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Appointment not found');
    return row;
  }

  private async spotOrFail(org: string, id: string): Promise<YardSpot> {
    requireUuid(id, 'spot_id');
    const row = await this.spots.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Yard spot not found');
    return row;
  }

  private async checkInOrFail(org: string, id: string): Promise<YardCheckIn> {
    requireUuid(id, 'check_in_id');
    const row = await this.checkIns.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Check-in not found');
    return row;
  }

  private async moveOrFail(org: string, id: string): Promise<YardMove> {
    requireUuid(id, 'move_id');
    const row = await this.moves.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Yard move not found');
    return row;
  }

  private async detentionOrFail(org: string, id: string): Promise<DetentionEvent> {
    requireUuid(id, 'detention_id');
    const row = await this.detentions.findOne({
      where: { id, organization_id: org },
    });
    if (!row) throw new NotFoundException('Detention event not found');
    return row;
  }

  /** Busy windows for one door, optionally excluding one appointment. */
  private async doorWindows(
    org: string,
    doorId: string,
    excludeId?: string,
  ): Promise<DockAppointment[]> {
    const query = this.appointments
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId: org })
      .andWhere('a.door_id = :doorId', { doorId })
      .andWhere("a.status NOT IN ('cancelled','rescheduled','completed','no_show')");
    if (excludeId) query.andWhere('a.id <> :excludeId', { excludeId });
    return query.take(MAX_ROWS).getMany();
  }

  private assertSlotFree(
    rows: DockAppointment[],
    start: Date,
    end: Date,
  ): void {
    const fit = appointmentSlotFit({
      existing: rows.map((row) => ({
        start: row.window_start,
        end: row.window_end,
      })),
      start,
      end,
    });
    if (!fit) {
      throw new ConflictException('Door already has an appointment in that window');
    }
  }

  /** Free the spot a check-in currently holds, if any. */
  private async releaseSpot(
    manager: EntityManager,
    org: string,
    checkIn: YardCheckIn,
  ): Promise<void> {
    if (!checkIn.assigned_spot_id) return;
    const spot = await manager.findOne(YardSpot, {
      where: { id: checkIn.assigned_spot_id, organization_id: org },
    });
    if (!spot) return;
    spot.status = 'empty';
    spot.trailer_no = '';
    spot.asset_ref = '';
    spot.occupied_since = null;
    await manager.save(spot);
  }

  // ---------------------------------------------------------------- summary

  async summary(organizationId: string) {
    const from = new Date(Date.now() - 7 * DAY_MS);
    const [
      appointmentStatusRows,
      checkInStatusRows,
      moveStatusRows,
      doorStatusRows,
      spotStatusRows,
      detentionStatusRows,
      spotTotals,
      recentAppointments,
      departed,
      dwellRows,
      detentionRows,
    ] = await Promise.all([
      this.countByStatus(this.appointments, organizationId, 'a'),
      this.countByStatus(this.checkIns, organizationId, 'c'),
      this.countByStatus(this.moves, organizationId, 'm'),
      this.countByStatus(this.doors, organizationId, 'd'),
      this.countByStatus(this.spots, organizationId, 's'),
      this.countByStatus(this.detentions, organizationId, 't'),
      this.spots
        .createQueryBuilder('s')
        .select('COUNT(*)', 'total')
        .addSelect(`SUM(CASE WHEN s.status = 'occupied' THEN 1 ELSE 0 END)`, 'occupied')
        .where('s.organization_id = :organizationId', { organizationId })
        .getRawOne<{ total: string; occupied: string }>(),
      this.appointments
        .createQueryBuilder('a')
        .where('a.organization_id = :organizationId', { organizationId })
        .andWhere('a.window_start >= :from', { from })
        .take(MAX_ROWS * 4)
        .getMany(),
      this.checkIns.find({
        where: { organization_id: organizationId },
        take: MAX_ROWS * 4,
        order: { check_in_at: 'DESC' },
      }),
      this.checkIns
        .createQueryBuilder('c')
        .select('c.dwell_minutes', 'minutes')
        .where('c.organization_id = :organizationId', { organizationId })
        .andWhere('c.check_out_at IS NOT NULL')
        .take(MAX_ROWS * 4)
        .getRawMany<{ minutes: string }>(),
      this.detentions.find({
        where: { organization_id: organizationId },
        take: MAX_ROWS * 4,
        order: { created_at: 'DESC' },
      }),
    ]);

    const appointmentCounts = this.zeroed(APPOINTMENT_STATUSES);
    this.applyCounts(appointmentCounts, appointmentStatusRows);
    const checkInCounts = this.zeroed(CHECK_IN_STATUSES);
    this.applyCounts(checkInCounts, checkInStatusRows);
    const moveCounts = this.zeroed(YARD_MOVE_STATUSES);
    this.applyCounts(moveCounts, moveStatusRows);
    const doorCounts = this.zeroed(DOCK_DOOR_STATUSES);
    this.applyCounts(doorCounts, doorStatusRows);
    const spotCounts = this.zeroed(YARD_SPOT_STATUSES);
    this.applyCounts(spotCounts, spotStatusRows);
    const detentionCounts = this.zeroed(DETENTION_STATUSES);
    this.applyCounts(detentionCounts, detentionStatusRows);

    const totalSpots = Number(spotTotals?.total) || 0;
    const occupiedSpots = Number(spotTotals?.occupied) || 0;

    let scheduledMinutes = 0;
    let occupiedMinutes = 0;
    const now = Date.now();
    for (const appointment of recentAppointments) {
      const start = new Date(appointment.window_start).getTime();
      const end = new Date(appointment.window_end).getTime();
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      scheduledMinutes += (end - start) / MINUTE_MS;
      if (appointment.arrived_at) {
        const arrive = new Date(appointment.arrived_at).getTime();
        const leave = appointment.departed_at
          ? new Date(appointment.departed_at).getTime()
          : now;
        const overlapStart = Math.max(start, arrive);
        const overlapEnd = Math.min(end, leave);
        if (overlapEnd > overlapStart) {
          occupiedMinutes += overlapEnd - overlapStart;
        }
      }
    }

    const dwells = dwellRows.map((row) => Math.max(0, Number(row.minutes) || 0));
    const buckets = DWELL_ORDER.map((bucket) => ({
      bucket,
      count: dwells.filter((minutes) => dwellBucket(minutes) === bucket).length,
    }));

    const terminalNoShow = recentAppointments.filter(
      (row) => row.status === 'no_show',
    ).length;
    const terminalServed = recentAppointments.filter(
      (row) => row.status === 'completed' || row.status === 'no_show',
    ).length;
    const overdueTrailers = departed
      .filter((row) => row.detention_flag && row.status !== 'departed')
      .length;

    const horizon = new Date(now + 24 * HOUR_MS);
    const upcoming = recentAppointments
      .filter(
        (row) =>
          (row.status === 'requested' || row.status === 'confirmed') &&
          new Date(row.window_start).getTime() >= now &&
          new Date(row.window_start).getTime() <= horizon.getTime(),
      )
      .sort(
        (left, right) =>
          new Date(left.window_start).getTime() - new Date(right.window_start).getTime(),
      )
      .slice(0, 10);

    return {
      appointment_status_counts: appointmentCounts,
      check_in_status_counts: checkInCounts,
      move_status_counts: moveCounts,
      door_status_counts: doorCounts,
      spot_status_counts: spotCounts,
      detention_status_counts: detentionCounts,
      yard_occupancy_pct: yardOccupancy(occupiedSpots, totalSpots),
      occupied_spots: occupiedSpots,
      total_spots: totalSpots,
      door_utilization_pct: doorUtilization(occupiedMinutes, scheduledMinutes),
      scheduled_minutes: Math.round(scheduledMinutes),
      occupied_minutes: Math.round(occupiedMinutes),
      average_dwell_minutes: averageDwell(dwells),
      dwell_buckets: buckets,
      no_show_rate: noShowRate(terminalNoShow, terminalServed),
      detention_exposure: detentionExposure(
        detentionRows.map((row) => ({
          amount: Number(row.amount) || 0,
          status: row.status,
          billable_hours: Number(row.billable_hours) || 0,
        })),
      ),
      trailers_over_dwell_limit: overdueTrailers,
      upcoming_appointments: upcoming.map((row) => ({
        id: row.id,
        appointment_number: row.appointment_number,
        door_id: row.door_id,
        carrier: row.carrier,
        direction: row.direction,
        status: row.status,
        window_start: row.window_start,
        window_end: row.window_end,
      })),
      window_days: 7,
    };
  }

  private zeroed<T extends string>(statuses: readonly T[]): Record<T, number> {
    const out = {} as Record<T, number>;
    for (const status of statuses) out[status] = 0;
    return out;
  }

  private async countByStatus(
    repo: Repository<any>,
    organizationId: string,
    alias: string,
  ): Promise<Array<{ status: string; count: string }>> {
    return repo
      .createQueryBuilder(alias)
      .select(`${alias}.status`, 'status')
      .addSelect('COUNT(*)', 'count')
      .where(`${alias}.organization_id = :organizationId`, { organizationId })
      .groupBy(`${alias}.status`)
      .getRawMany<{ status: string; count: string }>();
  }

  private applyCounts(
    target: Record<string, number>,
    rows: Array<{ status: string; count: string }>,
  ): void {
    for (const row of rows) target[row.status] = Number(row.count) || 0;
  }

  // ------------------------------------------------------------------ doors

  listDoors(
    org: string,
    filters: {
      status?: DockDoorStatus;
      warehouseId?: string;
      doorType?: DockDoorType;
    } = {},
  ) {
    const query = this.doors
      .createQueryBuilder('d')
      .where('d.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('d.status = :status', { status: filters.status });
    if (filters.warehouseId) {
      query.andWhere('d.warehouse_id = :warehouseId', {
        warehouseId: filters.warehouseId,
      });
    }
    if (filters.doorType) {
      query.andWhere('d.door_type = :doorType', { doorType: filters.doorType });
    }
    return query.orderBy('d.code', 'ASC').take(MAX_ROWS).getMany();
  }

  async createDoor(actor: YardActor, body: LooseBody) {
    requireFields(body, ['warehouse_id', 'code']);
    requireUuid(body.warehouse_id, 'warehouse_id');
    const code = requireString(body.code, 'code', { required: true, max: 40 })!;
    const duplicate = await this.doors.findOne({
      where: { organization_id: actor.organization_id, code },
    });
    if (duplicate) throw new ConflictException('Door code already exists');
    const door = await this.doors.save(
      this.doors.create({
        organization_id: actor.organization_id,
        warehouse_id: body.warehouse_id,
        code,
        name: requireString(body.name, 'name', { max: 200 }) ?? '',
        door_type: body.door_type
          ? requireEnum(body.door_type, 'door_type', DOCK_DOOR_TYPES)
          : ('dock_leveler' as DockDoorType),
        status: 'available' as DockDoorStatus,
        supports_cold_chain: body.supports_cold_chain === undefined
          ? false
          : Boolean(body.supports_cold_chain),
        max_trailer_length_ft: Math.trunc(
          requireNumber(body.max_trailer_length_ft, 'max_trailer_length_ft', {
            min: 0,
            max: 100,
          }) ?? 0,
        ),
        temperature_zone: requireString(body.temperature_zone, 'temperature_zone', {
          max: 40,
        }) ?? '',
        trailer_no: requireString(body.trailer_no, 'trailer_no', { max: 60 }) ?? '',
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'yard.door.create', 'dock_door', door.id, { code });
    await this.emit(actor.organization_id, 'yard.door.created', {
      id: door.id,
      code,
    });
    return door;
  }

  getDoor(org: string, id: string) {
    return this.doorOrFail(org, id);
  }

  async updateDoor(actor: YardActor, id: string, body: LooseBody) {
    const door = await this.doorOrFail(actor.organization_id, id);
    const whitelist = [
      'name',
      'door_type',
      'supports_cold_chain',
      'max_trailer_length_ft',
      'temperature_zone',
      'trailer_no',
      'notes',
    ] as const;
    const patch = pickDefined<DockDoor>(body, whitelist);
    if (patch.door_type !== undefined) {
      patch.door_type = requireEnum(patch.door_type, 'door_type', DOCK_DOOR_TYPES);
    }
    if (patch.max_trailer_length_ft !== undefined) {
      patch.max_trailer_length_ft = Math.trunc(
        requireNumber(patch.max_trailer_length_ft, 'max_trailer_length_ft', {
          min: 0,
          max: 100,
        })!,
      );
    }
    if (patch.supports_cold_chain !== undefined) {
      patch.supports_cold_chain = Boolean(patch.supports_cold_chain);
    }
    Object.assign(door, patch);
    await this.doors.save(door);
    await this.log(actor, 'yard.door.update', 'dock_door', door.id);
    await this.emit(actor.organization_id, 'yard.door.updated', { id: door.id });
    return door;
  }

  async transitionDoor(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['status']);
    const next = requireEnum(body.status, 'status', DOCK_DOOR_STATUSES);
    const door = await this.doorOrFail(actor.organization_id, id);
    if (door.status === next) return door;
    if (!DOOR_TRANSITIONS[door.status].includes(next)) {
      throw new BadRequestException(
        `Cannot move door from ${door.status} to ${next}`,
      );
    }
    const previous = door.status;
    door.status = next;
    if (next !== 'occupied') door.trailer_no = '';
    await this.doors.save(door);
    await this.log(actor, 'yard.door.status', 'dock_door', door.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'yard.door.status_changed', {
      id: door.id,
      status: next,
      previous_status: previous,
    });
    return door;
  }

  /** Occupied vs scheduled door minutes over a trailing window. */
  async doorUtilization(org: string, id: string, days = 7) {
    const door = await this.doorOrFail(org, id);
    const from = new Date(Date.now() - days * DAY_MS);
    const rows = await this.appointments.find({
      where: { organization_id: org, door_id: id },
      order: { window_start: 'DESC' },
      take: MAX_ROWS * 4,
    });
    let scheduled = 0;
    let occupied = 0;
    const now = Date.now();
    for (const row of rows) {
      const start = new Date(row.window_start).getTime();
      const end = new Date(row.window_end).getTime();
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      if (end < from.getTime()) continue;
      scheduled += (end - start) / MINUTE_MS;
      if (row.arrived_at) {
        const arrive = new Date(row.arrived_at).getTime();
        const leave = row.departed_at ? new Date(row.departed_at).getTime() : now;
        const overlapStart = Math.max(start, arrive);
        const overlapEnd = Math.min(end, leave);
        if (overlapEnd > overlapStart) occupied += overlapEnd - overlapStart;
      }
    }
    return {
      door_id: door.id,
      code: door.code,
      status: door.status,
      window_days: days,
      appointment_count: rows.length,
      scheduled_minutes: Math.round(scheduled),
      occupied_minutes: Math.round(occupied),
      utilization_pct: doorUtilization(occupied, scheduled),
    };
  }

  // ------------------------------------------------------------------ spots

  listSpots(
    org: string,
    filters: {
      status?: YardSpotStatus;
      warehouseId?: string;
      zone?: string;
      spotType?: YardSpotType;
    } = {},
  ) {
    const query = this.spots
      .createQueryBuilder('s')
      .where('s.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('s.status = :status', { status: filters.status });
    if (filters.warehouseId) {
      query.andWhere('s.warehouse_id = :warehouseId', {
        warehouseId: filters.warehouseId,
      });
    }
    if (filters.zone) query.andWhere('s.zone = :zone', { zone: filters.zone });
    if (filters.spotType) {
      query.andWhere('s.spot_type = :spotType', { spotType: filters.spotType });
    }
    return query.orderBy('s.code', 'ASC').take(MAX_ROWS).getMany();
  }

  async createSpot(actor: YardActor, body: LooseBody) {
    requireFields(body, ['warehouse_id', 'code']);
    requireUuid(body.warehouse_id, 'warehouse_id');
    const code = requireString(body.code, 'code', { required: true, max: 60 })!;
    const duplicate = await this.spots.findOne({
      where: { organization_id: actor.organization_id, code },
    });
    if (duplicate) throw new ConflictException('Spot code already exists');
    const spot = await this.spots.save(
      this.spots.create({
        organization_id: actor.organization_id,
        warehouse_id: body.warehouse_id,
        code,
        zone: requireString(body.zone, 'zone', { max: 60 }) ?? '',
        spot_type: body.spot_type
          ? requireEnum(body.spot_type, 'spot_type', YARD_SPOT_TYPES)
          : ('trailer' as YardSpotType),
        status: 'empty' as YardSpotStatus,
        trailer_no: requireString(body.trailer_no, 'trailer_no', { max: 60 }) ?? '',
        asset_ref: requireString(body.asset_ref, 'asset_ref', { max: 120 }) ?? '',
        temperature_zone: requireString(body.temperature_zone, 'temperature_zone', {
          max: 40,
        }) ?? '',
        supports_cold_chain: body.supports_cold_chain === undefined
          ? false
          : Boolean(body.supports_cold_chain),
        max_trailer_length_ft: Math.trunc(
          requireNumber(body.max_trailer_length_ft, 'max_trailer_length_ft', {
            min: 0,
            max: 100,
          }) ?? 0,
        ),
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'yard.spot.create', 'yard_spot', spot.id, { code });
    await this.emit(actor.organization_id, 'yard.spot.created', {
      id: spot.id,
      code,
    });
    return spot;
  }

  getSpot(org: string, id: string) {
    return this.spotOrFail(org, id);
  }

  async updateSpot(actor: YardActor, id: string, body: LooseBody) {
    const spot = await this.spotOrFail(actor.organization_id, id);
    const whitelist = [
      'zone',
      'spot_type',
      'supports_cold_chain',
      'max_trailer_length_ft',
      'temperature_zone',
      'notes',
    ] as const;
    const patch = pickDefined<YardSpot>(body, whitelist);
    if (patch.spot_type !== undefined) {
      patch.spot_type = requireEnum(patch.spot_type, 'spot_type', YARD_SPOT_TYPES);
    }
    if (patch.supports_cold_chain !== undefined) {
      patch.supports_cold_chain = Boolean(patch.supports_cold_chain);
    }
    if (patch.max_trailer_length_ft !== undefined) {
      patch.max_trailer_length_ft = Math.trunc(
        requireNumber(patch.max_trailer_length_ft, 'max_trailer_length_ft', {
          min: 0,
          max: 100,
        })!,
      );
    }
    Object.assign(spot, patch);
    await this.spots.save(spot);
    await this.log(actor, 'yard.spot.update', 'yard_spot', spot.id);
    await this.emit(actor.organization_id, 'yard.spot.updated', { id: spot.id });
    return spot;
  }

  async transitionSpot(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['status']);
    const next = requireEnum(body.status, 'status', YARD_SPOT_STATUSES);
    const spot = await this.spotOrFail(actor.organization_id, id);
    if (spot.status === next) return spot;
    if (!SPOT_TRANSITIONS[spot.status].includes(next)) {
      throw new BadRequestException(
        `Cannot move spot from ${spot.status} to ${next}`,
      );
    }
    const previous = spot.status;
    spot.status = next;
    if (next === 'empty') {
      spot.trailer_no = '';
      spot.asset_ref = '';
      spot.occupied_since = null;
    }
    if (next === 'occupied' && !spot.occupied_since) spot.occupied_since = new Date();
    await this.spots.save(spot);
    await this.log(actor, 'yard.spot.status', 'yard_spot', spot.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'yard.spot.status_changed', {
      id: spot.id,
      status: next,
      previous_status: previous,
    });
    return spot;
  }

  /** Occupancy rollup per zone plus the yard-wide percentage. */
  async spotOccupancy(org: string) {
    const rows = await this.spots
      .createQueryBuilder('s')
      .select('COALESCE(s.zone, \'\')', 'zone')
      .addSelect('COUNT(*)', 'total')
      .addSelect(
        `SUM(CASE WHEN s.status = 'occupied' THEN 1 ELSE 0 END)`,
        'occupied',
      )
      .addSelect(
        `SUM(CASE WHEN s.status = 'reserved' THEN 1 ELSE 0 END)`,
        'reserved',
      )
      .addSelect(
        `SUM(CASE WHEN s.status IN ('blocked','maintenance') THEN 1 ELSE 0 END)`,
        'unavailable',
      )
      .where('s.organization_id = :organizationId', { organizationId: org })
      .groupBy('s.zone')
      .orderBy('s.zone', 'ASC')
      .getRawMany<{
        zone: string;
        total: string;
        occupied: string;
        reserved: string;
        unavailable: string;
      }>();
    let totalSpots = 0;
    let occupiedSpots = 0;
    const zones = rows.map((row) => {
      const total = Number(row.total) || 0;
      const occupied = Number(row.occupied) || 0;
      totalSpots += total;
      occupiedSpots += occupied;
      return {
        zone: row.zone,
        total_spots: total,
        occupied_spots: occupied,
        reserved_spots: Number(row.reserved) || 0,
        unavailable_spots: Number(row.unavailable) || 0,
        occupancy_pct: yardOccupancy(occupied, total),
      };
    });
    return {
      zones,
      total_spots: totalSpots,
      occupied_spots: occupiedSpots,
      yard_occupancy_pct: yardOccupancy(occupiedSpots, totalSpots),
    };
  }

  // ----------------------------------------------------------- appointments

  listAppointments(
    org: string,
    filters: {
      status?: AppointmentStatus;
      direction?: AppointmentDirection;
      doorId?: string;
      from?: string;
      to?: string;
    } = {},
  ) {
    const query = this.appointments
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('a.status = :status', { status: filters.status });
    if (filters.direction) {
      query.andWhere('a.direction = :direction', { direction: filters.direction });
    }
    if (filters.doorId) {
      query.andWhere('a.door_id = :doorId', { doorId: filters.doorId });
    }
    if (filters.from) {
      const from = this.requireTimestamp(filters.from, 'from');
      query.andWhere('a.window_end >= :from', { from });
    }
    if (filters.to) {
      const to = this.requireTimestamp(filters.to, 'to');
      query.andWhere('a.window_start <= :to', { to });
    }
    return query
      .orderBy('a.window_start', 'ASC')
      .addOrderBy('a.created_at', 'DESC')
      .take(MAX_ROWS)
      .getMany();
  }

  /** The next N hours of open slots, oldest first. */
  upcomingAppointments(org: string, hours = 24) {
    const now = new Date();
    const horizon = new Date(now.getTime() + hours * HOUR_MS);
    return this.appointments
      .createQueryBuilder('a')
      .where('a.organization_id = :organizationId', { organizationId: org })
      .andWhere('a.window_start >= :now', { now })
      .andWhere('a.window_start <= :horizon', { horizon })
      .andWhere('a.status IN (:...statuses)', { statuses: ['requested', 'confirmed'] })
      .orderBy('a.window_start', 'ASC')
      .take(50)
      .getMany();
  }

  async createAppointment(actor: YardActor, body: LooseBody) {
    requireFields(body, ['warehouse_id', 'window_start', 'window_end']);
    requireUuid(body.warehouse_id, 'warehouse_id');
    const windowStart = this.requireTimestamp(body.window_start, 'window_start');
    const windowEnd = this.requireTimestamp(body.window_end, 'window_end');
    if (windowEnd <= windowStart) {
      throw new BadRequestException('window_end must be after window_start');
    }
    const autoAssign = body.auto_assign === undefined ? true : Boolean(body.auto_assign);

    let doorId: string | null = null;
    if (body.door_id) {
      requireUuid(body.door_id, 'door_id');
      const door = await this.doorOrFail(actor.organization_id, body.door_id);
      if (door.warehouse_id !== body.warehouse_id) {
        throw new BadRequestException('Door belongs to a different warehouse');
      }
      if (door.status === 'maintenance' || door.status === 'blocked') {
        throw new ConflictException(`Door is ${door.status}`);
      }
      this.assertSlotFree(
        await this.doorWindows(actor.organization_id, door.id),
        windowStart,
        windowEnd,
      );
      doorId = door.id;
    } else if (autoAssign) {
      const candidates = await this.doors.find({
        where: { organization_id: actor.organization_id, warehouse_id: body.warehouse_id },
        order: { code: 'ASC' },
        take: MAX_ROWS,
      });
      for (const candidate of candidates) {
        if (candidate.status !== 'available') continue;
        const busy = await this.doorWindows(actor.organization_id, candidate.id);
        const fit = appointmentSlotFit({
          existing: busy.map((row) => ({ start: row.window_start, end: row.window_end })),
          start: windowStart,
          end: windowEnd,
        });
        if (fit) {
          doorId = candidate.id;
          break;
        }
      }
      if (!doorId) {
        throw new ConflictException('No available door fits the requested window');
      }
    }

    const appointment = await this.appointments.save(
      this.appointments.create({
        organization_id: actor.organization_id,
        appointment_number: await this.nextNumber(
          this.appointments,
          actor.organization_id,
          'appointment_number',
          APPOINTMENT_PREFIX,
        ),
        warehouse_id: body.warehouse_id,
        door_id: doorId,
        carrier: requireString(body.carrier, 'carrier', { max: 160 }) ?? '',
        carrier_code: requireString(body.carrier_code, 'carrier_code', { max: 60 }) ?? '',
        direction: body.direction
          ? requireEnum(body.direction, 'direction', APPOINTMENT_DIRECTIONS)
          : ('inbound' as AppointmentDirection),
        bol_number: requireString(body.bol_number, 'bol_number', { max: 60 }) ?? '',
        po_number: requireString(body.po_number, 'po_number', { max: 60 }) ?? '',
        asn_number: requireString(body.asn_number, 'asn_number', { max: 60 }) ?? '',
        so_number: requireString(body.so_number, 'so_number', { max: 60 }) ?? '',
        trailer_no: requireString(body.trailer_no, 'trailer_no', { max: 60 }) ?? '',
        driver_name: requireString(body.driver_name, 'driver_name', { max: 160 }) ?? '',
        driver_phone: requireString(body.driver_phone, 'driver_phone', { max: 40 }) ?? '',
        window_start: windowStart,
        window_end: windowEnd,
        priority: body.priority
          ? requireEnum(body.priority, 'priority', APPOINTMENT_PRIORITIES)
          : ('medium' as AppointmentPriority),
        status: 'requested' as AppointmentStatus,
        reschedule_count: 0,
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'yard.appointment.create', 'dock_appointment', appointment.id, {
      door_id: doorId,
    });
    await this.emit(actor.organization_id, 'yard.appointment.created', {
      id: appointment.id,
      door_id: doorId,
      window_start: appointment.window_start,
    });
    return appointment;
  }

  getAppointment(org: string, id: string) {
    return this.appointmentOrFail(org, id);
  }

  async updateAppointment(actor: YardActor, id: string, body: LooseBody) {
    const row = await this.appointmentOrFail(actor.organization_id, id);
    if (row.status === 'completed' || row.status === 'no_show') {
      throw new BadRequestException(`Cannot edit a ${row.status} appointment`);
    }
    const whitelist = [
      'carrier',
      'carrier_code',
      'direction',
      'bol_number',
      'po_number',
      'asn_number',
      'so_number',
      'trailer_no',
      'driver_name',
      'driver_phone',
      'priority',
      'notes',
    ] as const;
    const patch = pickDefined<DockAppointment>(body, whitelist);
    if (patch.direction !== undefined) {
      patch.direction = requireEnum(patch.direction, 'direction', APPOINTMENT_DIRECTIONS);
    }
    if (patch.priority !== undefined) {
      patch.priority = requireEnum(patch.priority, 'priority', APPOINTMENT_PRIORITIES);
    }
    if (body.window_start !== undefined || body.window_end !== undefined) {
      throw new BadRequestException('Use the reschedule endpoint to move a window');
    }
    Object.assign(row, patch);
    await this.appointments.save(row);
    await this.log(actor, 'yard.appointment.update', 'dock_appointment', row.id);
    await this.emit(actor.organization_id, 'yard.appointment.updated', { id: row.id });
    return row;
  }

  async transitionAppointment(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['status']);
    const next = requireEnum(body.status, 'status', APPOINTMENT_STATUSES);
    const row = await this.appointmentOrFail(actor.organization_id, id);
    if (row.status === next) return row;
    if (!APPOINTMENT_TRANSITIONS[row.status].includes(next)) {
      throw new BadRequestException(
        `Cannot move appointment from ${row.status} to ${next}`,
      );
    }
    if (next === 'checked_in' && !row.door_id) {
      throw new BadRequestException('Assign a door before checking in');
    }
    const previous = row.status;
    row.status = next;
    const now = new Date();
    if (next === 'confirmed' && !row.confirmed_at) row.confirmed_at = now;
    if (next === 'checked_in' && !row.arrived_at) row.arrived_at = now;
    if (next === 'completed' && !row.departed_at) row.departed_at = now;
    await this.appointments.save(row);
    if (next === 'completed' && row.door_id) {
      const door = await this.doors.findOne({
        where: { id: row.door_id, organization_id: actor.organization_id },
      });
      if (door && door.status === 'occupied') {
        door.status = 'available';
        door.trailer_no = '';
        await this.doors.save(door);
      }
    }
    await this.log(actor, 'yard.appointment.status', 'dock_appointment', row.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'yard.appointment.status_changed', {
      id: row.id,
      status: next,
      previous_status: previous,
    });
    return row;
  }

  /** Move the window to a new slot: old row rescheduled, new row created. */
  async rescheduleAppointment(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['window_start', 'window_end']);
    const row = await this.appointmentOrFail(actor.organization_id, id);
    if (!APPOINTMENT_TRANSITIONS[row.status].includes('rescheduled')) {
      throw new BadRequestException(`Cannot reschedule a ${row.status} appointment`);
    }
    const windowStart = this.requireTimestamp(body.window_start, 'window_start');
    const windowEnd = this.requireTimestamp(body.window_end, 'window_end');
    if (windowEnd <= windowStart) {
      throw new BadRequestException('window_end must be after window_start');
    }
    if (row.door_id) {
      this.assertSlotFree(
        await this.doorWindows(actor.organization_id, row.door_id, row.id),
        windowStart,
        windowEnd,
      );
    }
    const doorId = row.door_id;
    const created = await this.dataSource.transaction(async (manager) => {
      row.status = 'rescheduled';
      await manager.save(row);
      const successor = await manager.save(
        manager.create(DockAppointment, {
          organization_id: actor.organization_id,
          appointment_number: await this.nextNumber(
            this.appointments,
            actor.organization_id,
            'appointment_number',
            APPOINTMENT_PREFIX,
          ),
          warehouse_id: row.warehouse_id,
          door_id: doorId,
          carrier: row.carrier,
          carrier_code: row.carrier_code,
          direction: row.direction,
          bol_number: row.bol_number,
          po_number: row.po_number,
          asn_number: row.asn_number,
          so_number: row.so_number,
          trailer_no: row.trailer_no,
          driver_name: row.driver_name,
          driver_phone: row.driver_phone,
          window_start: windowStart,
          window_end: windowEnd,
          priority: row.priority,
          status: 'requested' as AppointmentStatus,
          reschedule_count: row.reschedule_count + 1,
          rescheduled_from_id: row.id,
          notes: requireString(body.notes, 'notes', { max: 2000 }) ?? row.notes,
          created_by: actor.id,
        }),
      );
      return successor;
    });
    await this.log(actor, 'yard.appointment.reschedule', 'dock_appointment', created.id, {
      from_id: row.id,
    });
    await this.emit(actor.organization_id, 'yard.appointment.rescheduled', {
      id: created.id,
      previous_id: row.id,
      window_start: created.window_start,
    });
    return created;
  }

  /** Assign (or change) the door, honouring the door's existing bookings. */
  async assignAppointmentDoor(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['door_id']);
    requireUuid(body.door_id, 'door_id');
    const row = await this.appointmentOrFail(actor.organization_id, id);
    const door = await this.doorOrFail(actor.organization_id, body.door_id);
    if (door.warehouse_id !== row.warehouse_id) {
      throw new BadRequestException('Door belongs to a different warehouse');
    }
    if (door.status === 'maintenance' || door.status === 'blocked') {
      throw new ConflictException(`Door is ${door.status}`);
    }
    this.assertSlotFree(
      await this.doorWindows(actor.organization_id, door.id, row.id),
      row.window_start,
      row.window_end,
    );
    const previousDoor = row.door_id;
    row.door_id = door.id;
    if (row.status === 'requested') {
      row.status = 'confirmed';
      if (!row.confirmed_at) row.confirmed_at = new Date();
    }
    await this.appointments.save(row);
    await this.log(actor, 'yard.appointment.assign_door', 'dock_appointment', row.id, {
      door_id: door.id,
    });
    await this.emit(actor.organization_id, 'yard.appointment.door_assigned', {
      id: row.id,
      door_id: door.id,
      previous_door_id: previousDoor,
    });
    return row;
  }

  // -------------------------------------------------------------- check-ins

  listCheckIns(
    org: string,
    filters: {
      status?: CheckInStatus;
      direction?: CheckInDirection;
      trailerNo?: string;
      spotId?: string;
    } = {},
  ) {
    const query = this.checkIns
      .createQueryBuilder('c')
      .where('c.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('c.status = :status', { status: filters.status });
    if (filters.direction) {
      query.andWhere('c.direction = :direction', { direction: filters.direction });
    }
    if (filters.trailerNo) {
      query.andWhere('c.trailer_no = :trailerNo', { trailerNo: filters.trailerNo });
    }
    if (filters.spotId) {
      query.andWhere('c.assigned_spot_id = :spotId', { spotId: filters.spotId });
    }
    return query.orderBy('c.check_in_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async createCheckIn(actor: YardActor, body: LooseBody) {
    requireFields(body, ['warehouse_id', 'trailer_no']);
    requireUuid(body.warehouse_id, 'warehouse_id');
    const trailerNo = requireString(body.trailer_no, 'trailer_no', {
      required: true,
      max: 60,
    })!;
    let appointment: DockAppointment | null = null;
    if (body.appointment_id) {
      appointment = await this.appointmentOrFail(
        actor.organization_id,
        body.appointment_id,
      );
    }
    const checkInAt = body.check_in_at
      ? this.requireTimestamp(body.check_in_at, 'check_in_at')
      : new Date();
    const direction = body.direction
      ? requireEnum(body.direction, 'direction', CHECK_IN_DIRECTIONS)
      : ((appointment?.direction ?? 'inbound') as CheckInDirection);

    let spotId: string | null = null;
    if (body.assigned_spot_id) {
      const spot = await this.spotOrFail(actor.organization_id, body.assigned_spot_id);
      if (spot.status === 'occupied') {
        throw new ConflictException('Spot is already occupied');
      }
      spotId = spot.id;
    }

    const row = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(YardCheckIn, {
          organization_id: actor.organization_id,
          check_in_number: await this.nextNumber(
            this.checkIns,
            actor.organization_id,
            'check_in_number',
            CHECK_IN_PREFIX,
          ),
          warehouse_id: body.warehouse_id,
          appointment_id: appointment?.id ?? null,
          trailer_no: trailerNo,
          chassis_no: requireString(body.chassis_no, 'chassis_no', { max: 60 }) ?? '',
          seal_no: requireString(body.seal_no, 'seal_no', { max: 60 }) ?? '',
          driver_name:
            requireString(body.driver_name, 'driver_name', { max: 160 }) ??
            appointment?.driver_name ??
            '',
          driver_phone:
            requireString(body.driver_phone, 'driver_phone', { max: 40 }) ??
            appointment?.driver_phone ??
            '',
          carrier:
            requireString(body.carrier, 'carrier', { max: 160 }) ??
            appointment?.carrier ??
            '',
          direction,
          check_in_at: checkInAt,
          check_out_at: null,
          assigned_spot_id: spotId,
          status: body.status
            ? requireEnum(body.status, 'status', CHECK_IN_STATUSES)
            : (spotId ? ('moved' as CheckInStatus) : ('waiting' as CheckInStatus)),
          dwell_minutes: 0,
          detention_flag: false,
          temperature_zone: requireString(body.temperature_zone, 'temperature_zone', {
            max: 40,
          }) ?? '',
          supports_cold_chain: body.supports_cold_chain === undefined
            ? false
            : Boolean(body.supports_cold_chain),
          notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
          created_by: actor.id,
        }),
      );
      if (spotId) {
        const spot = await manager.findOne(YardSpot, {
          where: { id: spotId, organization_id: actor.organization_id },
        });
        if (spot) {
          spot.status = 'occupied';
          spot.trailer_no = trailerNo;
          spot.asset_ref = created.check_in_number;
          spot.occupied_since = checkInAt;
          await manager.save(spot);
        }
      }
      if (appointment && ['requested', 'confirmed'].includes(appointment.status)) {
        appointment.status = 'checked_in';
        if (!appointment.arrived_at) appointment.arrived_at = checkInAt;
        await manager.save(appointment);
      }
      return created;
    });
    await this.log(actor, 'yard.check_in.create', 'yard_check_in', row.id, {
      trailer_no: trailerNo,
    });
    await this.emit(actor.organization_id, 'yard.check_in.created', {
      id: row.id,
      trailer_no: trailerNo,
      spot_id: spotId,
    });
    return row;
  }

  getCheckIn(org: string, id: string) {
    return this.checkInOrFail(org, id);
  }

  /** Record the departure: computes dwell, detention exposure, frees the spot. */
  async checkOutCheckIn(actor: YardActor, id: string, body: LooseBody) {
    const row = await this.checkInOrFail(actor.organization_id, id);
    if (row.check_out_at) {
      throw new BadRequestException('Check-in already closed');
    }
    if (row.status === 'departed' || row.status === 'rejected') {
      throw new BadRequestException(`Check-in is ${row.status}`);
    }
    const checkOutAt = body.check_out_at
      ? this.requireTimestamp(body.check_out_at, 'check_out_at')
      : new Date();
    if (checkOutAt <= row.check_in_at) {
      throw new BadRequestException('check_out_at must be after check_in_at');
    }
    const minutes = dwellMinutes(row.check_in_at, checkOutAt);
    const freeHours = requireNumber(body.free_time_hours, 'free_time_hours', {
      min: 0,
      max: 24 * 60,
    });
    let detentionFlag = row.detention_flag;
    if (freeHours !== undefined) {
      const free = freeTimeRemaining({
        free_time_hours: freeHours,
        arrived_at: row.check_in_at,
        as_of: checkOutAt,
      });
      detentionFlag = free.over_free_time;
    } else if (body.detention_flag !== undefined) {
      detentionFlag = Boolean(body.detention_flag);
    }
    const updated = await this.dataSource.transaction(async (manager) => {
      row.check_out_at = checkOutAt;
      row.dwell_minutes = minutes;
      row.detention_flag = detentionFlag;
      row.status = 'departed';
      const saved = await manager.save(row);
      await this.releaseSpot(manager, actor.organization_id, row);
      if (row.appointment_id) {
        const appointment = await manager.findOne(DockAppointment, {
          where: { id: row.appointment_id, organization_id: actor.organization_id },
        });
        if (
          appointment &&
          ['checked_in', 'at_door'].includes(appointment.status) &&
          APPOINTMENT_TRANSITIONS[appointment.status].includes('completed')
        ) {
          appointment.status = 'completed';
          if (!appointment.departed_at) appointment.departed_at = checkOutAt;
          await manager.save(appointment);
        }
      }
      return saved;
    });
    await this.log(actor, 'yard.check_in.check_out', 'yard_check_in', updated.id, {
      dwell_minutes: minutes,
      detention_flag: detentionFlag,
    });
    await this.emit(actor.organization_id, 'yard.check_in.checked_out', {
      id: updated.id,
      dwell_minutes: minutes,
      detention_flag: detentionFlag,
    });
    return updated;
  }

  async transitionCheckIn(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['status']);
    const next = requireEnum(body.status, 'status', CHECK_IN_STATUSES);
    const row = await this.checkInOrFail(actor.organization_id, id);
    if (row.status === next) return row;
    if (!CHECK_IN_TRANSITIONS[row.status].includes(next)) {
      throw new BadRequestException(
        `Cannot move check-in from ${row.status} to ${next}`,
      );
    }
    if (row.check_out_at) {
      throw new BadRequestException('Check-in already closed');
    }
    const previous = row.status;
    const updated = await this.dataSource.transaction(async (manager) => {
      row.status = next;
      const saved = await manager.save(row);
      if (next === 'at_door') {
        await this.releaseSpot(manager, actor.organization_id, row);
        if (row.appointment_id) {
          const appointment = await manager.findOne(DockAppointment, {
            where: { id: row.appointment_id, organization_id: actor.organization_id },
          });
          if (
            appointment &&
            ['requested', 'confirmed', 'checked_in'].includes(appointment.status) &&
            APPOINTMENT_TRANSITIONS[appointment.status].includes('at_door')
          ) {
            appointment.status = 'at_door';
            await manager.save(appointment);
          }
        }
      }
      return saved;
    });
    await this.log(actor, 'yard.check_in.status', 'yard_check_in', updated.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'yard.check_in.status_changed', {
      id: updated.id,
      status: next,
      previous_status: previous,
    });
    return updated;
  }

  /** Park the trailer on a yard spot; the spot becomes occupied. */
  async assignCheckInSpot(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['assigned_spot_id']);
    requireUuid(body.assigned_spot_id, 'assigned_spot_id');
    const row = await this.checkInOrFail(actor.organization_id, id);
    if (row.check_out_at) {
      throw new BadRequestException('Check-in already closed');
    }
    const spot = await this.spotOrFail(actor.organization_id, body.assigned_spot_id);
    if (spot.status === 'occupied' && spot.id !== row.assigned_spot_id) {
      throw new ConflictException('Spot is already occupied');
    }
    if (spot.status === 'blocked' || spot.status === 'maintenance') {
      throw new ConflictException(`Spot is ${spot.status}`);
    }
    const updated = await this.dataSource.transaction(async (manager) => {
      const previousSpotId = row.assigned_spot_id;
      row.assigned_spot_id = spot.id;
      if (row.status === 'waiting' || row.status === 'checked_in') {
        row.status = 'moved';
      }
      const saved = await manager.save(row);
      if (previousSpotId && previousSpotId !== spot.id) {
        const previousSpot = await manager.findOne(YardSpot, {
          where: { id: previousSpotId, organization_id: actor.organization_id },
        });
        if (previousSpot) {
          previousSpot.status = 'empty';
          previousSpot.trailer_no = '';
          previousSpot.asset_ref = '';
          previousSpot.occupied_since = null;
          await manager.save(previousSpot);
        }
      }
      spot.status = 'occupied';
      spot.trailer_no = row.trailer_no;
      spot.asset_ref = row.check_in_number;
      if (!spot.occupied_since) spot.occupied_since = row.check_in_at;
      await manager.save(spot);
      return saved;
    });
    await this.log(actor, 'yard.check_in.assign_spot', 'yard_check_in', updated.id, {
      spot_id: spot.id,
    });
    await this.emit(actor.organization_id, 'yard.check_in.spot_assigned', {
      id: updated.id,
      spot_id: spot.id,
    });
    return updated;
  }

  // ------------------------------------------------------------------ moves

  listMoves(
    org: string,
    filters: {
      status?: YardMoveStatus;
      assignedTo?: string;
      checkInId?: string;
      moveType?: YardMoveType;
    } = {},
  ) {
    const query = this.moves
      .createQueryBuilder('m')
      .where('m.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('m.status = :status', { status: filters.status });
    if (filters.assignedTo) {
      query.andWhere('m.assigned_to = :assignedTo', { assignedTo: filters.assignedTo });
    }
    if (filters.checkInId) {
      query.andWhere('m.check_in_id = :checkInId', { checkInId: filters.checkInId });
    }
    if (filters.moveType) {
      query.andWhere('m.move_type = :moveType', { moveType: filters.moveType });
    }
    return query.orderBy('m.requested_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async createMove(actor: YardActor, body: LooseBody) {
    requireFields(body, ['warehouse_id', 'move_type']);
    requireUuid(body.warehouse_id, 'warehouse_id');
    const moveType = requireEnum(body.move_type, 'move_type', YARD_MOVE_TYPES);
    const needsFrom = moveType === 'spot_to_spot' || moveType === 'drop';
    const needsTo = moveType === 'spot_to_spot' || moveType === 'hook';
    if (needsFrom) requireFields(body, ['from_spot_id']);
    if (needsTo) requireFields(body, ['to_spot_id']);
    if (body.from_spot_id) requireUuid(body.from_spot_id, 'from_spot_id');
    if (body.to_spot_id) requireUuid(body.to_spot_id, 'to_spot_id');
    if (body.from_spot_id && body.from_spot_id === body.to_spot_id) {
      throw new BadRequestException('from_spot_id and to_spot_id must differ');
    }
    let fromSpot: YardSpot | null = null;
    let toSpot: YardSpot | null = null;
    if (body.from_spot_id) {
      fromSpot = await this.spotOrFail(actor.organization_id, body.from_spot_id);
    }
    if (body.to_spot_id) {
      toSpot = await this.spotOrFail(actor.organization_id, body.to_spot_id);
      if (toSpot.status === 'occupied') {
        throw new ConflictException('Destination spot is already occupied');
      }
      if (toSpot.status === 'blocked' || toSpot.status === 'maintenance') {
        throw new ConflictException(`Destination spot is ${toSpot.status}`);
      }
    }
    let checkIn: YardCheckIn | null = null;
    if (body.check_in_id) {
      checkIn = await this.checkInOrFail(actor.organization_id, body.check_in_id);
    }
    const trailerNo =
      requireString(body.trailer_no, 'trailer_no', { max: 60 }) ??
      fromSpot?.trailer_no ??
      checkIn?.trailer_no ??
      '';
    const move = await this.moves.save(
      this.moves.create({
        organization_id: actor.organization_id,
        move_number: await this.nextNumber(
          this.moves,
          actor.organization_id,
          'move_number',
          MOVE_PREFIX,
        ),
        warehouse_id: body.warehouse_id,
        check_in_id: checkIn?.id ?? null,
        trailer_no: trailerNo,
        from_spot_id: fromSpot?.id ?? null,
        to_spot_id: toSpot?.id ?? null,
        from_spot_code: fromSpot?.code ?? '',
        to_spot_code: toSpot?.code ?? '',
        move_type: moveType,
        status: 'queued' as YardMoveStatus,
        reason: requireString(body.reason, 'reason', { max: 500 }) ?? '',
        requested_at: new Date(),
        dwell_avoided_minutes: Math.max(
          0,
          Math.trunc(
            requireNumber(body.dwell_avoided_minutes, 'dwell_avoided_minutes', {
              min: 0,
              max: 100000,
            }) ?? 0,
          ),
        ),
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'yard.move.create', 'yard_move', move.id, {
      move_type: moveType,
    });
    await this.emit(actor.organization_id, 'yard.move.created', {
      id: move.id,
      move_type: moveType,
      trailer_no: trailerNo,
    });
    return move;
  }

  getMove(org: string, id: string) {
    return this.moveOrFail(org, id);
  }

  async assignMove(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['assigned_to']);
    requireUuid(body.assigned_to, 'assigned_to');
    const move = await this.moveOrFail(actor.organization_id, id);
    if (move.status !== 'queued') {
      throw new ConflictException('Only queued moves can be assigned');
    }
    move.assigned_to = body.assigned_to;
    move.assigned_name = requireString(body.assigned_name, 'assigned_name', { max: 160 }) ?? '';
    move.status = 'assigned';
    move.assigned_at = new Date();
    await this.moves.save(move);
    await this.log(actor, 'yard.move.assign', 'yard_move', move.id, {
      assigned_to: move.assigned_to,
    });
    await this.emit(actor.organization_id, 'yard.move.assigned', {
      id: move.id,
      assigned_to: move.assigned_to,
    });
    return move;
  }

  async transitionMove(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['status']);
    const next = requireEnum(body.status, 'status', YARD_MOVE_STATUSES);
    const move = await this.moveOrFail(actor.organization_id, id);
    if (move.status === next) return move;
    if (!MOVE_TRANSITIONS[move.status].includes(next)) {
      throw new BadRequestException(`Cannot transition move from ${move.status} to ${next}`);
    }
    if (next === 'assigned' && !move.assigned_to) {
      throw new BadRequestException('Assign a jockey before starting the move');
    }
    const previous = move.status;
    const updated = await this.dataSource.transaction(async (manager) => {
      move.status = next;
      if (next === 'in_progress' && !move.assigned_at) move.assigned_at = new Date();
      if (next === 'completed') move.completed_at = new Date();
      const saved = await manager.save(move);
      if (next === 'completed') {
        if (move.from_spot_id) {
          const fromSpot = await manager.findOne(YardSpot, {
            where: { id: move.from_spot_id, organization_id: actor.organization_id },
          });
          if (fromSpot) {
            fromSpot.status = 'empty';
            fromSpot.trailer_no = '';
            fromSpot.asset_ref = '';
            fromSpot.occupied_since = null;
            await manager.save(fromSpot);
          }
        }
        if (move.to_spot_id) {
          const toSpot = await manager.findOne(YardSpot, {
            where: { id: move.to_spot_id, organization_id: actor.organization_id },
          });
          if (toSpot && toSpot.status !== 'occupied') {
            toSpot.status = 'occupied';
            toSpot.trailer_no = move.trailer_no;
            toSpot.asset_ref = move.check_in_id ?? move.move_number;
            toSpot.occupied_since = new Date();
            await manager.save(toSpot);
          }
        }
        if (move.check_in_id) {
          const checkIn = await manager.findOne(YardCheckIn, {
            where: { id: move.check_in_id, organization_id: actor.organization_id },
          });
          if (checkIn && !checkIn.check_out_at && checkIn.status !== 'departed') {
            checkIn.status = move.to_spot_id ? 'moved' : 'at_door';
            checkIn.assigned_spot_id = move.to_spot_id ?? checkIn.assigned_spot_id;
            await manager.save(checkIn);
          }
        }
      }
      return saved;
    });
    await this.log(actor, 'yard.move.status', 'yard_move', updated.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'yard.move.status_changed', {
      id: updated.id,
      status: next,
      previous_status: previous,
    });
    return updated;
  }

  // -------------------------------------------------------------- detentions

  listDetentions(
    org: string,
    filters: {
      status?: DetentionStatus;
      carrier?: string;
      trailerNo?: string;
    } = {},
  ) {
    const query = this.detentions
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId: org });
    if (filters.status) query.andWhere('t.status = :status', { status: filters.status });
    if (filters.carrier) {
      query.andWhere('t.carrier = :carrier', { carrier: filters.carrier });
    }
    if (filters.trailerNo) {
      query.andWhere('t.trailer_no = :trailerNo', { trailerNo: filters.trailerNo });
    }
    return query.orderBy('t.started_at', 'DESC').take(MAX_ROWS).getMany();
  }

  async createDetention(actor: YardActor, body: LooseBody) {
    requireFields(body, ['warehouse_id']);
    requireUuid(body.warehouse_id, 'warehouse_id');
    const currency = body.currency
      ? this.requireCurrency(body.currency, 'currency')
      : 'INR';
    const event = await this.detentions.save(
      this.detentions.create({
        organization_id: actor.organization_id,
        detention_number: await this.nextNumber(
          this.detentions,
          actor.organization_id,
          'detention_number',
          DETENTION_PREFIX,
        ),
        warehouse_id: body.warehouse_id,
        carrier: requireString(body.carrier, 'carrier', { max: 160 }) ?? '',
        trailer_no: requireString(body.trailer_no, 'trailer_no', { max: 60 }) ?? '',
        container_no: requireString(body.container_no, 'container_no', { max: 60 }) ?? '',
        bol_number: requireString(body.bol_number, 'bol_number', { max: 60 }) ?? '',
        free_time_hours: round2(
          requireNumber(body.free_time_hours, 'free_time_hours', {
            min: 0,
            max: 24 * 60,
          }) ?? 24,
        ),
        started_at: body.started_at
          ? this.requireTimestamp(body.started_at, 'started_at')
          : new Date(),
        ended_at: body.ended_at ? this.requireTimestamp(body.ended_at, 'ended_at') : null,
        minimum_hours: round2(
          requireNumber(body.minimum_hours, 'minimum_hours', {
            min: 0,
            max: 24 * 60,
          }) ?? 0,
        ),
        rate: round2(requireNumber(body.rate, 'rate', { min: 0, max: 1_000_000 }) ?? 0),
        currency,
        billable_hours: 0,
        amount: 0,
        status: 'pending' as DetentionStatus,
        waiver_reason: '',
        notes: requireString(body.notes, 'notes', { max: 2000 }) ?? '',
        created_by: actor.id,
      }),
    );
    await this.log(actor, 'yard.detention.create', 'detention_event', event.id, {
      carrier: event.carrier,
    });
    await this.emit(actor.organization_id, 'yard.detention.created', {
      id: event.id,
      carrier: event.carrier,
    });
    return event;
  }

  getDetention(org: string, id: string) {
    return this.detentionOrFail(org, id);
  }

  async updateDetention(actor: YardActor, id: string, body: LooseBody) {
    const event = await this.detentionOrFail(actor.organization_id, id);
    if (event.status === 'paid' || event.status === 'waived') {
      throw new BadRequestException(`Cannot edit a ${event.status} detention event`);
    }
    const whitelist = [
      'carrier',
      'trailer_no',
      'container_no',
      'bol_number',
      'free_time_hours',
      'minimum_hours',
      'rate',
      'notes',
    ] as const;
    const patch = pickDefined<DetentionEvent>(body, whitelist);
    for (const key of ['free_time_hours', 'minimum_hours'] as const) {
      if (patch[key] !== undefined) {
        patch[key] = round2(
          requireNumber(patch[key], key, { min: 0, max: 24 * 60 })!,
        );
      }
    }
    if (patch.rate !== undefined) {
      patch.rate = round2(requireNumber(patch.rate, 'rate', { min: 0, max: 1_000_000 })!);
    }
    if (patch.free_time_hours !== undefined || patch.rate !== undefined) {
      patch.amount = detentionCharge({
        billable_hours: event.billable_hours,
        rate: patch.rate ?? Number(event.rate),
        minimum_hours: patch.minimum_hours ?? Number(event.minimum_hours),
      });
    }
    Object.assign(event, patch);
    await this.detentions.save(event);
    await this.log(actor, 'yard.detention.update', 'detention_event', event.id);
    await this.emit(actor.organization_id, 'yard.detention.updated', { id: event.id });
    return event;
  }

  /** Close the free-time window: derive billable hours and the amount due. */
  async closeDetention(actor: YardActor, id: string, body: LooseBody) {
    const event = await this.detentionOrFail(actor.organization_id, id);
    if (event.ended_at) {
      throw new BadRequestException('Detention event already closed');
    }
    if (event.status === 'waived') {
      throw new BadRequestException('Detention event was waived');
    }
    const endedAt = body.ended_at
      ? this.requireTimestamp(body.ended_at, 'ended_at')
      : new Date();
    if (endedAt <= event.started_at) {
      throw new BadRequestException('ended_at must be after started_at');
    }
    const elapsedHours = round2((endedAt.getTime() - event.started_at.getTime()) / HOUR_MS);
    const billable = round2(
      Math.max(0, elapsedHours - Number(event.free_time_hours || 0)),
    );
    const rate = patchNumber(body.rate, Number(event.rate) || 0);
    const minimum = patchNumber(body.minimum_hours, Number(event.minimum_hours) || 0);
    const amount = detentionCharge({
      billable_hours: billable,
      rate,
      minimum_hours: minimum,
    });
    event.ended_at = endedAt;
    event.billable_hours = billable;
    event.rate = round2(rate);
    event.minimum_hours = round2(minimum);
    event.amount = amount;
    if (event.status === 'pending' && amount > 0) {
      event.status = 'approved';
    }
    event.decided_by = actor.id;
    event.decided_at = new Date();
    await this.detentions.save(event);
    await this.log(actor, 'yard.detention.close', 'detention_event', event.id, {
      billable_hours: billable,
      amount,
    });
    await this.emit(actor.organization_id, 'yard.detention.closed', {
      id: event.id,
      billable_hours: billable,
      amount,
    });
    return event;
  }

  async transitionDetention(actor: YardActor, id: string, body: LooseBody) {
    requireFields(body, ['status']);
    const next = requireEnum(body.status, 'status', DETENTION_STATUSES);
    const event = await this.detentionOrFail(actor.organization_id, id);
    if (event.status === next) return event;
    if (!DETENTION_TRANSITIONS[event.status].includes(next)) {
      throw new BadRequestException(
        `Cannot move detention from ${event.status} to ${next}`,
      );
    }
    if (next === 'waived') {
      requireFields(body, ['waiver_reason']);
    }
    const previous = event.status;
    event.status = next;
    if (next === 'waived') {
      event.waiver_reason = requireString(body.waiver_reason, 'waiver_reason', {
        required: true,
        max: 500,
      })!;
    } else if (body.waiver_reason !== undefined) {
      event.waiver_reason = requireString(body.waiver_reason, 'waiver_reason', {
        max: 500,
      })!;
    }
    event.decided_by = actor.id;
    event.decided_at = new Date();
    await this.detentions.save(event);
    await this.log(actor, 'yard.detention.status', 'detention_event', event.id, {
      status: next,
    });
    await this.emit(actor.organization_id, 'yard.detention.status_changed', {
      id: event.id,
      status: next,
      previous_status: previous,
    });
    return event;
  }

  /** Exposure rollup for finance, grouped by lifecycle status. */
  async detentionExposure(org: string, status?: DetentionStatus): Promise<ReturnType<typeof detentionExposure>> {
    const query = this.detentions
      .createQueryBuilder('t')
      .where('t.organization_id = :organizationId', { organizationId: org });
    if (status) query.andWhere('t.status = :status', { status });
    const rows = await query.orderBy('t.started_at', 'DESC').take(MAX_ROWS * 4).getMany();
    return detentionExposure(
      rows.map((row) => ({
        amount: Number(row.amount) || 0,
        status: row.status,
        billable_hours: Number(row.billable_hours) || 0,
      })),
    );
  }

  /** Recompute `dwell_minutes` for stays that are still open (housekeeping). */
  async refreshOpenDwell(actor: YardActor, hours = 168) {
    const rows = await this.checkIns.find({
      where: { organization_id: actor.organization_id, status: 'waiting' },
      take: MAX_ROWS,
      order: { check_in_at: 'ASC' },
    });
    const updated: YardCheckIn[] = [];
    for (const row of rows) {
      if (hours > 0 && dwellMinutes(row.check_in_at) > hours * 60) continue;
      row.dwell_minutes = dwellMinutes(row.check_in_at);
      updated.push(await this.checkIns.save(row));
    }
    if (updated.length > 0) {
      await this.log(actor, 'yard.check_in.refresh_dwell', 'yard_check_in', updated[0].id, {
        refreshed: updated.length,
      });
    }
    return { refreshed: updated.length, check_in_ids: updated.map((row) => row.id) };
  }
}

/** Optional numeric override with a sane fallback. */
function patchNumber(value: unknown, fallback: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}