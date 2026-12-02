import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  Desk,
  Facility,
  FacilityAsset,
  FacilityRoomBooking,
  FacilityWorkOrder,
  Room,
  Visitor,
} from './entities';
import {
  assetAvailability,
  bookingCapacityFit,
  deskUtilisation,
  hasBookingConflict,
  round2,
  toDate,
  toNumber,
  workOrderPriorityScore,
  workOrderSla,
} from './facility-management-math.util';
import {
  AssignAssetDto,
  AssignDeskDto,
  AssignWorkOrderDto,
  BookRoomDto,
  CheckInVisitorDto,
  CheckOutVisitorDto,
  CreateDeskDto,
  CreateFacilityAssetDto,
  CreateFacilityDto,
  CreateRoomDto,
  CreateVisitorDto,
  CreateWorkOrderDto,
  DeskQueryDto,
  FacilityAssetQueryDto,
  FacilityQueryDto,
  ReleaseDeskDto,
  ReleaseRoomDto,
  RoomBookingQueryDto,
  RoomQueryDto,
  UpdateDeskDto,
  UpdateFacilityAssetDto,
  UpdateFacilityDto,
  UpdateRoomDto,
  UpdateVisitorDto,
  UpdateWorkOrderDto,
  VisitorQueryDto,
  WorkOrderQueryDto,
} from './dto';

const FACILITY_RESOURCE = 'facility_facility';
const ROOM_RESOURCE = 'facility_room';
const DESK_RESOURCE = 'facility_desk';
const VISITOR_RESOURCE = 'facility_visitor';
const WORK_ORDER_RESOURCE = 'facility_work_order';
const ASSET_RESOURCE = 'facility_asset';
const BOOKING_RESOURCE = 'facility_room_booking';

const MAX_PAGE_SIZE = 100;

interface ListWindow {
  page: number;
  limit: number;
}

function windowOf(q: { page?: number; limit?: number }): ListWindow {
  const limit = Math.min(Math.max(q.limit ?? 20, 1), MAX_PAGE_SIZE);
  const page = Math.max(q.page ?? 1, 1);
  return { page, limit };
}

@Injectable()
export class FacilityManagementService {
  private readonly logger = new Logger(FacilityManagementService.name);

  constructor(
    @InjectRepository(Facility)
    private readonly facilityRepo: Repository<Facility>,
    @InjectRepository(Room)
    private readonly roomRepo: Repository<Room>,
    @InjectRepository(Desk)
    private readonly deskRepo: Repository<Desk>,
    @InjectRepository(Visitor)
    private readonly visitorRepo: Repository<Visitor>,
    @InjectRepository(FacilityRoomBooking)
    private readonly bookingRepo: Repository<FacilityRoomBooking>,
    @InjectRepository(FacilityWorkOrder)
    private readonly workOrderRepo: Repository<FacilityWorkOrder>,
    @InjectRepository(FacilityAsset)
    private readonly assetRepo: Repository<FacilityAsset>,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  /* ================================================================= */
  /* Shared helpers                                                     */
  /* ================================================================= */

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  private actorId(actor: any): string | null {
    return actor?.id ?? actor?.sub ?? actor?.userId ?? null;
  }

  private async audit(
    actor: any,
    orgId: string,
    action: string,
    resourceType: string,
    resourceId: string,
    metadata?: Record<string, unknown>,
  ) {
    try {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: this.actorId(actor),
        userId: this.actorId(actor),
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata,
      });
    } catch (error) {
      this.logger.warn(`Facility audit ${action} failed: ${String(error)}`);
    }
  }

  private async emit(orgId: string, eventType: string, data: Record<string, any>) {
    if (!this.webhooks) return;
    try {
      await this.webhooks.dispatchEvent(orgId, eventType, data);
    } catch (error) {
      this.logger.warn(`Facility event ${eventType} could not be dispatched: ${String(error)}`);
    }
  }

  /** Sequential, tenant-scoped document numbers (e.g. `WO-20261201-0007`). */
  private async nextDocumentNumber(
    repo: Repository<any>,
    orgId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  /* ================================================================= */
  /* Facilities                                                         */
  /* ================================================================= */

  async listFacilities(orgId: string, q: FacilityQueryDto) {
    const { page, limit } = windowOf(q);
    const qb = this.facilityRepo
      .createQueryBuilder('f')
      .where('f.organization_id = :orgId', { orgId });

    if (q.facilityId) qb.andWhere('f.id = :facilityId', { facilityId: q.facilityId });
    if (q.type?.length) qb.andWhere('f.facility_type IN (:...types)', { types: q.type });
    if (q.status?.length) qb.andWhere('f.status IN (:...statuses)', { statuses: q.status });
    if (q.isHeadquarters !== undefined) {
      qb.andWhere('f.is_headquarters = :hq', { hq: q.isHeadquarters });
    }
    if (q.search?.trim()) {
      const term = `%${q.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('f.code ILIKE :term', { term })
            .orWhere('f.name ILIKE :term', { term })
            .orWhere('f.city ILIKE :term', { term });
        }),
      );
    }

    const [items, total] = await qb
      .orderBy('f.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async getFacility(orgId: string, id: string) {
    const facility = await this.facilityRepo.findOne({
      where: { id, organizationId: orgId },
    });
    if (!facility) throw new NotFoundException('Facility not found');
    return facility;
  }

  async createFacility(orgId: string, actor: any, dto: CreateFacilityDto) {
    const code = dto.code.trim();
    const existing = await this.facilityRepo.findOne({
      where: { organizationId: orgId, code },
    });
    if (existing) throw new ConflictException('A facility with this code already exists');

    if (dto.isHeadquarters) {
      const hqCount = await this.facilityRepo.count({
        where: { organizationId: orgId, isHeadquarters: true },
      });
      if (hqCount > 0) {
        throw new ConflictException('Another facility is already marked as headquarters');
      }
    }

    const facility = this.facilityRepo.create({
      organizationId: orgId,
      code,
      name: dto.name.trim(),
      description: dto.description ?? null,
      type: dto.type ?? 'office',
      status: dto.status ?? 'active',
      streetAddress: dto.streetAddress ?? null,
      city: dto.city ?? null,
      stateProvince: dto.stateProvince ?? null,
      postalCode: dto.postalCode ?? null,
      country: dto.country ?? null,
      timezone: dto.timezone ?? null,
      phone: dto.phone ?? null,
      email: dto.email ?? null,
      siteManager: dto.siteManager ?? null,
      totalFloorArea: dto.totalFloorArea ?? null,
      operatingHours: dto.operatingHours ?? null,
      isHeadquarters: dto.isHeadquarters ?? false,
      createdBy: this.actorId(actor),
    });
    const saved = await this.facilityRepo.save(facility);
    await this.audit(actor, orgId, 'facility.created', FACILITY_RESOURCE, saved.id, {
      code: saved.code,
      name: saved.name,
    });
    await this.emit(orgId, 'facility.created', {
      organization_id: orgId,
      facility_id: saved.id,
      code: saved.code,
    });
    return saved;
  }

  async updateFacility(orgId: string, actor: any, id: string, dto: UpdateFacilityDto) {
    const facility = await this.getFacility(orgId, id);
    if (dto.code && dto.code.trim() !== facility.code) {
      const dup = await this.facilityRepo.findOne({
        where: { organizationId: orgId, code: dto.code.trim() },
      });
      if (dup) throw new ConflictException('A facility with this code already exists');
    }
    if (dto.isHeadquarters === true && !facility.isHeadquarters) {
      const hqCount = await this.facilityRepo.count({
        where: { organizationId: orgId, isHeadquarters: true },
      });
      if (hqCount > 0) {
        throw new ConflictException('Another facility is already marked as headquarters');
      }
    }

    if (dto.code !== undefined) facility.code = dto.code.trim();
    if (dto.name !== undefined) facility.name = dto.name.trim();
    if (dto.description !== undefined) facility.description = dto.description;
    if (dto.type !== undefined) facility.type = dto.type;
    if (dto.status !== undefined) facility.status = dto.status;
    if (dto.streetAddress !== undefined) facility.streetAddress = dto.streetAddress;
    if (dto.city !== undefined) facility.city = dto.city;
    if (dto.stateProvince !== undefined) facility.stateProvince = dto.stateProvince;
    if (dto.postalCode !== undefined) facility.postalCode = dto.postalCode;
    if (dto.country !== undefined) facility.country = dto.country;
    if (dto.timezone !== undefined) facility.timezone = dto.timezone;
    if (dto.phone !== undefined) facility.phone = dto.phone;
    if (dto.email !== undefined) facility.email = dto.email;
    if (dto.siteManager !== undefined) facility.siteManager = dto.siteManager;
    if (dto.totalFloorArea !== undefined) facility.totalFloorArea = dto.totalFloorArea;
    if (dto.operatingHours !== undefined) facility.operatingHours = dto.operatingHours;
    if (dto.isHeadquarters !== undefined) facility.isHeadquarters = dto.isHeadquarters;

    const saved = await this.facilityRepo.save(facility);
    await this.audit(actor, orgId, 'facility.updated', FACILITY_RESOURCE, saved.id, dto as Record<string, unknown>);
    await this.emit(orgId, 'facility.updated', {
      organization_id: orgId,
      facility_id: saved.id,
    });
    return saved;
  }

  async deleteFacility(orgId: string, actor: any, id: string) {
    const facility = await this.getFacility(orgId, id);
    const [roomCount, deskCount, visitorCount, workOrderCount, assetCount] =
      await Promise.all([
        this.roomRepo.count({ where: { facilityId: id, organizationId: orgId } }),
        this.deskRepo
          .createQueryBuilder('d')
          .innerJoin('d.room', 'r')
          .where('d.organizationId = :orgId', { orgId })
          .andWhere('r.facilityId = :facilityId', { facilityId: id })
          .getCount(),
        this.visitorRepo.count({ where: { facilityId: id, organizationId: orgId } }),
        this.workOrderRepo.count({ where: { facilityId: id, organizationId: orgId } }),
        this.assetRepo.count({ where: { facilityId: id, organizationId: orgId } }),
      ]);
    const blockers = [
      roomCount ? `${roomCount} room(s)` : null,
      deskCount ? `${deskCount} desk(s)` : null,
      visitorCount ? `${visitorCount} visitor(s)` : null,
      workOrderCount ? `${workOrderCount} work order(s)` : null,
      assetCount ? `${assetCount} asset(s)` : null,
    ].filter(Boolean);
    if (blockers.length) {
      throw new BadRequestException(
        `Cannot delete facility while it still has ${blockers.join(', ')}`,
      );
    }
    await this.facilityRepo.remove(facility);
    await this.audit(actor, orgId, 'facility.deleted', FACILITY_RESOURCE, id, {
      code: facility.code,
    });
    await this.emit(orgId, 'facility.deleted', { organization_id: orgId, facility_id: id });
    return { deleted: true };
  }

  /* ================================================================= */
  /* Rooms                                                              */
  /* ================================================================= */

  async listRooms(orgId: string, q: RoomQueryDto) {
    const { page, limit } = windowOf(q);
    const qb = this.roomRepo
      .createQueryBuilder('r')
      .where('r.organization_id = :orgId', { orgId });

    if (q.facilityId) qb.andWhere('r.facility_id = :facilityId', { facilityId: q.facilityId });
    if (q.type?.length) qb.andWhere('r.room_type IN (:...types)', { types: q.type });
    if (q.status?.length) qb.andWhere('r.status IN (:...statuses)', { statuses: q.status });
    if (q.isBookable !== undefined) {
      qb.andWhere('r.is_bookable = :bookable', { bookable: q.isBookable });
    }
    if (q.search?.trim()) {
      const term = `%${q.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub.where('r.code ILIKE :term', { term }).orWhere('r.name ILIKE :term', { term });
        }),
      );
    }

    const [items, total] = await qb
      .orderBy('r.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async getRoom(orgId: string, id: string) {
    const room = await this.roomRepo.findOne({ where: { id, organizationId: orgId } });
    if (!room) throw new NotFoundException('Room not found');
    return room;
  }

  async createRoom(orgId: string, actor: any, dto: CreateRoomDto) {
    const facility = await this.getFacility(orgId, dto.facilityId);
    const code = dto.code.trim();
    const existing = await this.roomRepo.findOne({
      where: { organizationId: orgId, facilityId: facility.id, code },
    });
    if (existing) throw new ConflictException('Room code already exists in this facility');

    const room = this.roomRepo.create({
      organizationId: orgId,
      facilityId: facility.id,
      code,
      name: dto.name.trim(),
      description: dto.description ?? null,
      type: dto.type ?? 'meeting',
      status: dto.status ?? 'available',
      capacity: dto.capacity ?? 1,
      floorNumber: dto.floorNumber ?? null,
      wingSection: dto.wingSection ?? null,
      hasProjector: dto.hasProjector ?? false,
      hasWhiteboard: dto.hasWhiteboard ?? false,
      hasVideoConference: dto.hasVideoConference ?? false,
      hasPhone: dto.hasPhone ?? false,
      airConditioning: dto.airConditioning ?? false,
      hourlyRate: dto.hourlyRate ?? null,
      isBookable: dto.isBookable ?? true,
      bookingLeadTimeHours: dto.bookingLeadTimeHours ?? 0,
      bookingMaxHours: dto.bookingMaxHours ?? null,
    });
    const saved = await this.roomRepo.save(room);
    await this.audit(actor, orgId, 'room.created', ROOM_RESOURCE, saved.id, {
      facility_id: facility.id,
      code: saved.code,
    });
    await this.emit(orgId, 'room.created', {
      organization_id: orgId,
      room_id: saved.id,
      facility_id: facility.id,
    });
    return saved;
  }

  async updateRoom(orgId: string, actor: any, id: string, dto: UpdateRoomDto) {
    const room = await this.getRoom(orgId, id);
    if (dto.code && dto.code.trim() !== room.code) {
      const dup = await this.roomRepo.findOne({
        where: { organizationId: orgId, facilityId: room.facilityId, code: dto.code.trim() },
      });
      if (dup) throw new ConflictException('Room code already exists in this facility');
    }

    if (dto.code !== undefined) room.code = dto.code.trim();
    if (dto.name !== undefined) room.name = dto.name.trim();
    if (dto.description !== undefined) room.description = dto.description;
    if (dto.type !== undefined) room.type = dto.type;
    if (dto.status !== undefined) room.status = dto.status;
    if (dto.capacity !== undefined) room.capacity = dto.capacity;
    if (dto.floorNumber !== undefined) room.floorNumber = dto.floorNumber;
    if (dto.wingSection !== undefined) room.wingSection = dto.wingSection;
    if (dto.hasProjector !== undefined) room.hasProjector = dto.hasProjector;
    if (dto.hasWhiteboard !== undefined) room.hasWhiteboard = dto.hasWhiteboard;
    if (dto.hasVideoConference !== undefined) room.hasVideoConference = dto.hasVideoConference;
    if (dto.hasPhone !== undefined) room.hasPhone = dto.hasPhone;
    if (dto.airConditioning !== undefined) room.airConditioning = dto.airConditioning;
    if (dto.hourlyRate !== undefined) room.hourlyRate = dto.hourlyRate;
    if (dto.isBookable !== undefined) room.isBookable = dto.isBookable;
    if (dto.bookingLeadTimeHours !== undefined) {
      room.bookingLeadTimeHours = dto.bookingLeadTimeHours;
    }
    if (dto.bookingMaxHours !== undefined) room.bookingMaxHours = dto.bookingMaxHours;

    const saved = await this.roomRepo.save(room);
    await this.audit(actor, orgId, 'room.updated', ROOM_RESOURCE, saved.id, dto as Record<string, unknown>);
    await this.emit(orgId, 'room.updated', { organization_id: orgId, room_id: saved.id });
    return saved;
  }

  async deleteRoom(orgId: string, actor: any, id: string) {
    const room = await this.getRoom(orgId, id);
    const deskCount = await this.deskRepo.count({
      where: { roomId: id, organizationId: orgId },
    });
    if (deskCount > 0) {
      throw new BadRequestException(
        `Cannot delete room while it still has ${deskCount} desk(s)`,
      );
    }
    await this.roomRepo.remove(room);
    await this.audit(actor, orgId, 'room.deleted', ROOM_RESOURCE, id, { code: room.code });
    await this.emit(orgId, 'room.deleted', { organization_id: orgId, room_id: id });
    return { deleted: true };
  }

  /* ================================================================= */
  /* Room bookings                                                      */
  /* ================================================================= */

  async listBookings(orgId: string, q: RoomBookingQueryDto) {
    const { page, limit } = windowOf(q);
    const qb = this.bookingRepo
      .createQueryBuilder('b')
      .where('b.organization_id = :orgId', { orgId });

    if (q.roomId) qb.andWhere('b.room_id = :roomId', { roomId: q.roomId });
    if (q.facilityId) qb.andWhere('b.facility_id = :facilityId', { facilityId: q.facilityId });
    if (q.from) qb.andWhere('b.end_at >= :from', { from: new Date(q.from) });
    if (q.to) qb.andWhere('b.start_at <= :to', { to: new Date(q.to) });

    const [items, total] = await qb
      .orderBy('b.start_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async bookRoom(orgId: string, actor: any, dto: BookRoomDto) {
    const room = await this.getRoom(orgId, dto.roomId);
    if (!room.isBookable) throw new BadRequestException('Room is not bookable');
    if (room.status !== 'available') {
      throw new BadRequestException('Room is not available for booking');
    }

    const start = new Date(dto.startAt);
    const end = new Date(dto.endAt);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      throw new BadRequestException('Invalid booking time range');
    }
    if (end <= start) throw new BadRequestException('Booking end must be after its start');

    const now = new Date();
    const leadMs = (room.bookingLeadTimeHours ?? 0) * 3_600_000;
    if (start.getTime() < now.getTime() + leadMs) {
      throw new BadRequestException(
        room.bookingLeadTimeHours
          ? `Room requires ${room.bookingLeadTimeHours}h lead time before booking`
          : 'Cannot book in the past',
      );
    }
    if (room.bookingMaxHours) {
      const hours = (end.getTime() - start.getTime()) / 3_600_000;
      if (hours > room.bookingMaxHours) {
        throw new BadRequestException(
          `Booking exceeds the maximum allowed duration of ${room.bookingMaxHours}h`,
        );
      }
    }

    const attendees = dto.attendeeCount ?? 1;
    if (attendees > room.capacity) {
      throw new BadRequestException(
        `Attendee count ${attendees} exceeds room capacity ${room.capacity}`,
      );
    }

    const existing = await this.bookingRepo.find({
      where: { organizationId: orgId, roomId: room.id, status: 'confirmed' },
    });
    const conflict = hasBookingConflict(start, end, existing as any);
    if (conflict) {
      throw new ConflictException(
        'Room is already booked for an overlapping time window',
      );
    }

    const booking = this.bookingRepo.create({
      organizationId: orgId,
      roomId: room.id,
      facilityId: room.facilityId,
      title: dto.title.trim(),
      purpose: dto.purpose ?? null,
      startAt: start,
      endAt: end,
      bookedBy: dto.bookedBy.trim(),
      bookedByEmail: dto.bookedByEmail.trim(),
      attendeeCount: attendees,
      status: 'confirmed',
      createdBy: this.actorId(actor),
    });
    const saved = await this.bookingRepo.save(booking);
    await this.audit(actor, orgId, 'room.booked', BOOKING_RESOURCE, saved.id, {
      room_id: room.id,
      title: saved.title,
      start_at: start,
      end_at: end,
    });
    await this.emit(orgId, 'room.booked', {
      organization_id: orgId,
      room_id: room.id,
      booking_id: saved.id,
      booked_by: saved.bookedBy,
    });
    return saved;
  }

  async releaseRoom(orgId: string, actor: any, dto: ReleaseRoomDto) {
    const booking = await this.bookingRepo.findOne({
      where: { id: dto.bookingId, organizationId: orgId },
    });
    if (!booking) throw new NotFoundException('Booking not found');
    if (booking.status !== 'confirmed') {
      throw new ConflictException(`Booking is already ${booking.status}`);
    }
    booking.status = 'cancelled';
    booking.cancelledReason = dto.reason ?? null;
    const saved = await this.bookingRepo.save(booking);
    await this.audit(actor, orgId, 'room.released', BOOKING_RESOURCE, saved.id, {
      room_id: saved.roomId,
      reason: dto.reason,
    });
    await this.emit(orgId, 'room.released', {
      organization_id: orgId,
      booking_id: saved.id,
      room_id: saved.roomId,
    });
    return saved;
  }

  /**
   * Availability calendar for a room: the confirmed windows that are already
   * taken plus the free windows between them inside the requested range.
   */
  async roomAvailability(orgId: string, roomId: string, from: string, to: string) {
    const room = await this.getRoom(orgId, roomId);
    const start = new Date(from);
    const end = new Date(to);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new BadRequestException('Invalid availability window');
    }
    const bookings = await this.bookingRepo.find({
      where: { organizationId: orgId, roomId: room.id, status: 'confirmed' },
      order: { startAt: 'ASC' },
    });

    const busy = bookings
      .map((booking) => ({
        id: booking.id,
        title: booking.title,
        start_at: booking.startAt,
        end_at: booking.endAt,
        booked_by: booking.bookedBy,
      }))
      .filter((slot) => {
        const slotStart = toDate(slot.start_at);
        const slotEnd = toDate(slot.end_at);
        return !!slotStart && !!slotEnd && slotStart < end && slotEnd > start;
      });

    const free: Array<{ start_at: string; end_at: string }> = [];
    let cursor = start.getTime();
    for (const slot of busy) {
      const slotStart = toDate(slot.start_at) as Date;
      const slotEnd = toDate(slot.end_at) as Date;
      if (slotStart.getTime() > cursor) {
        free.push({
          start_at: new Date(cursor).toISOString(),
          end_at: new Date(Math.min(slotStart.getTime(), end.getTime())).toISOString(),
        });
      }
      cursor = Math.max(cursor, slotEnd.getTime());
    }
    if (cursor < end.getTime()) {
      free.push({ start_at: new Date(cursor).toISOString(), end_at: end.toISOString() });
    }

    return {
      room_id: room.id,
      room: { id: room.id, code: room.code, name: room.name, capacity: room.capacity },
      window: { from: start.toISOString(), to: end.toISOString() },
      busy,
      free,
      capacity_fit_pct: bookingCapacityFit(bookings as any, room.capacity),
    };
  }

  /* ================================================================= */
  /* Desks                                                              */
  /* ================================================================= */

  async listDesks(orgId: string, q: DeskQueryDto) {
    const { page, limit } = windowOf(q);
    const qb = this.deskRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });

    if (q.roomId) qb.andWhere('d.room_id = :roomId', { roomId: q.roomId });
    if (q.type?.length) qb.andWhere('d.desk_type IN (:...types)', { types: q.type });
    if (q.status?.length) qb.andWhere('d.status IN (:...statuses)', { statuses: q.status });
    if (q.isAccessible !== undefined) {
      qb.andWhere('d.is_accessible = :accessible', { accessible: q.isAccessible });
    }
    if (q.search?.trim()) {
      const term = `%${q.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub.where('d.code ILIKE :term', { term }).orWhere('d.name ILIKE :term', { term });
        }),
      );
    }

    const [items, total] = await qb
      .orderBy('d.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async getDesk(orgId: string, id: string) {
    const desk = await this.deskRepo.findOne({ where: { id, organizationId: orgId } });
    if (!desk) throw new NotFoundException('Desk not found');
    return desk;
  }

  async createDesk(orgId: string, actor: any, dto: CreateDeskDto) {
    const room = await this.getRoom(orgId, dto.roomId);
    const code = dto.code.trim();
    const existing = await this.deskRepo.findOne({
      where: { organizationId: orgId, roomId: room.id, code },
    });
    if (existing) throw new ConflictException('Desk code already exists in this room');

    const desk = this.deskRepo.create({
      organizationId: orgId,
      roomId: room.id,
      code,
      name: dto.name.trim(),
      description: dto.description ?? null,
      type: dto.type ?? 'hot',
      status: dto.status ?? 'available',
      floorNumber: dto.floorNumber ?? null,
      rowLabel: dto.rowLabel ?? null,
      hasMonitor: dto.hasMonitor ?? false,
      hasDockingStation: dto.hasDockingStation ?? false,
      hasPhone: dto.hasPhone ?? false,
      isAccessible: dto.isAccessible ?? false,
    });
    const saved = await this.deskRepo.save(desk);
    await this.audit(actor, orgId, 'desk.created', DESK_RESOURCE, saved.id, {
      room_id: room.id,
      code: saved.code,
    });
    await this.emit(orgId, 'desk.created', {
      organization_id: orgId,
      desk_id: saved.id,
      room_id: room.id,
    });
    return saved;
  }

  async updateDesk(orgId: string, actor: any, id: string, dto: UpdateDeskDto) {
    const desk = await this.getDesk(orgId, id);
    if (dto.code && dto.code.trim() !== desk.code) {
      const dup = await this.deskRepo.findOne({
        where: { organizationId: orgId, roomId: desk.roomId, code: dto.code.trim() },
      });
      if (dup) throw new ConflictException('Desk code already exists in this room');
    }

    if (dto.code !== undefined) desk.code = dto.code.trim();
    if (dto.name !== undefined) desk.name = dto.name.trim();
    if (dto.description !== undefined) desk.description = dto.description;
    if (dto.type !== undefined) desk.type = dto.type;
    if (dto.status !== undefined) desk.status = dto.status;
    if (dto.floorNumber !== undefined) desk.floorNumber = dto.floorNumber;
    if (dto.rowLabel !== undefined) desk.rowLabel = dto.rowLabel;
    if (dto.hasMonitor !== undefined) desk.hasMonitor = dto.hasMonitor;
    if (dto.hasDockingStation !== undefined) desk.hasDockingStation = dto.hasDockingStation;
    if (dto.hasPhone !== undefined) desk.hasPhone = dto.hasPhone;
    if (dto.isAccessible !== undefined) desk.isAccessible = dto.isAccessible;

    const saved = await this.deskRepo.save(desk);
    await this.audit(actor, orgId, 'desk.updated', DESK_RESOURCE, saved.id, dto as Record<string, unknown>);
    await this.emit(orgId, 'desk.updated', { organization_id: orgId, desk_id: saved.id });
    return saved;
  }

  async deleteDesk(orgId: string, actor: any, id: string) {
    const desk = await this.getDesk(orgId, id);
    await this.deskRepo.remove(desk);
    await this.audit(actor, orgId, 'desk.deleted', DESK_RESOURCE, id, { code: desk.code });
    await this.emit(orgId, 'desk.deleted', { organization_id: orgId, desk_id: id });
    return { deleted: true };
  }

  async assignDesk(orgId: string, actor: any, dto: AssignDeskDto) {
    const desk = await this.getDesk(orgId, dto.deskId);
    if (desk.status === 'assigned' || desk.status === 'occupied') {
      throw new ConflictException('Desk is already assigned');
    }
    if (desk.status === 'maintenance') {
      throw new BadRequestException('Desk is under maintenance and cannot be assigned');
    }
    desk.status = 'assigned';
    desk.assignedTo = dto.assignedTo.trim();
    desk.assignedToEmail = dto.assignedToEmail.trim();
    desk.assignedAt = new Date();
    const saved = await this.deskRepo.save(desk);
    await this.audit(actor, orgId, 'desk.assigned', DESK_RESOURCE, saved.id, {
      assigned_to: saved.assignedTo,
    });
    await this.emit(orgId, 'desk.assigned', {
      organization_id: orgId,
      desk_id: saved.id,
      assigned_to: saved.assignedTo,
    });
    return saved;
  }

  async releaseDesk(orgId: string, actor: any, dto: ReleaseDeskDto) {
    const desk = await this.getDesk(orgId, dto.deskId);
    desk.status = 'available';
    desk.assignedTo = null;
    desk.assignedToEmail = null;
    desk.assignedAt = null;
    const saved = await this.deskRepo.save(desk);
    await this.audit(actor, orgId, 'desk.released', DESK_RESOURCE, saved.id, {
      reason: dto.reason,
    });
    await this.emit(orgId, 'desk.released', { organization_id: orgId, desk_id: saved.id });
    return saved;
  }

  /* ================================================================= */
  /* Visitors                                                           */
  /* ================================================================= */

  async listVisitors(orgId: string, q: VisitorQueryDto) {
    const { page, limit } = windowOf(q);
    const qb = this.visitorRepo
      .createQueryBuilder('v')
      .where('v.organization_id = :orgId', { orgId });

    if (q.facilityId) qb.andWhere('v.facility_id = :facilityId', { facilityId: q.facilityId });
    if (q.type?.length) qb.andWhere('v.visitor_type IN (:...types)', { types: q.type });
    if (q.status?.length) qb.andWhere('v.status IN (:...statuses)', { statuses: q.status });
    if (q.from) qb.andWhere('v.scheduled_at >= :from', { from: new Date(q.from) });
    if (q.to) qb.andWhere('v.scheduled_at <= :to', { to: new Date(q.to) });
    if (q.search?.trim()) {
      const term = `%${q.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('v.full_name ILIKE :term', { term })
            .orWhere('v.email ILIKE :term', { term })
            .orWhere('v.company ILIKE :term', { term })
            .orWhere('v.visitor_code ILIKE :term', { term });
        }),
      );
    }

    const [items, total] = await qb
      .orderBy('v.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async getVisitor(orgId: string, id: string) {
    const visitor = await this.visitorRepo.findOne({ where: { id, organizationId: orgId } });
    if (!visitor) throw new NotFoundException('Visitor not found');
    return visitor;
  }

  async createVisitor(orgId: string, actor: any, dto: CreateVisitorDto) {
    const facility = await this.getFacility(orgId, dto.facilityId);
    const visitorCode = await this.nextDocumentNumber(
      this.visitorRepo,
      orgId,
      'visitor_code',
      'VIS',
    );
    const visitor = this.visitorRepo.create({
      organizationId: orgId,
      facilityId: facility.id,
      visitorCode,
      fullName: dto.fullName.trim(),
      email: dto.email.trim().toLowerCase(),
      phone: dto.phone ?? null,
      type: dto.type ?? 'guest',
      company: dto.company ?? null,
      purpose: dto.purpose ?? null,
      hostName: dto.hostName ?? null,
      hostEmail: dto.hostEmail ?? null,
      hostPhone: dto.hostPhone ?? null,
      idType: dto.idType ?? 'none',
      idNumber: dto.idNumber ?? null,
      photoUrl: dto.photoUrl ?? null,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
      expectedDurationMinutes: dto.expectedDurationMinutes ?? null,
      status: 'scheduled',
      badgeIssued: false,
      notes: dto.notes ?? null,
    });
    const saved = await this.visitorRepo.save(visitor);
    await this.audit(actor, orgId, 'visitor.created', VISITOR_RESOURCE, saved.id, {
      facility_id: facility.id,
      full_name: saved.fullName,
      visitor_code: saved.visitorCode,
    });
    await this.emit(orgId, 'visitor.created', {
      organization_id: orgId,
      visitor_id: saved.id,
      facility_id: facility.id,
    });
    return saved;
  }

  async updateVisitor(orgId: string, actor: any, id: string, dto: UpdateVisitorDto) {
    const visitor = await this.getVisitor(orgId, id);
    if (dto.fullName !== undefined) visitor.fullName = dto.fullName.trim();
    if (dto.email !== undefined) visitor.email = dto.email.trim().toLowerCase();
    if (dto.phone !== undefined) visitor.phone = dto.phone;
    if (dto.type !== undefined) visitor.type = dto.type;
    if (dto.company !== undefined) visitor.company = dto.company;
    if (dto.purpose !== undefined) visitor.purpose = dto.purpose;
    if (dto.hostName !== undefined) visitor.hostName = dto.hostName;
    if (dto.hostEmail !== undefined) visitor.hostEmail = dto.hostEmail;
    if (dto.hostPhone !== undefined) visitor.hostPhone = dto.hostPhone;
    if (dto.idType !== undefined) visitor.idType = dto.idType;
    if (dto.idNumber !== undefined) visitor.idNumber = dto.idNumber;
    if (dto.photoUrl !== undefined) visitor.photoUrl = dto.photoUrl;
    if (dto.scheduledAt !== undefined) {
      visitor.scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
    }
    if (dto.expectedDurationMinutes !== undefined) {
      visitor.expectedDurationMinutes = dto.expectedDurationMinutes;
    }
    if (dto.status !== undefined) visitor.status = dto.status;
    if (dto.notes !== undefined) visitor.notes = dto.notes;

    const saved = await this.visitorRepo.save(visitor);
    await this.audit(actor, orgId, 'visitor.updated', VISITOR_RESOURCE, saved.id, dto as Record<string, unknown>);
    await this.emit(orgId, 'visitor.updated', {
      organization_id: orgId,
      visitor_id: saved.id,
    });
    return saved;
  }

  async checkInVisitor(orgId: string, actor: any, dto: CheckInVisitorDto) {
    const visitor = await this.getVisitor(orgId, dto.visitorId);
    if (visitor.status === 'checked_out') {
      throw new ConflictException('Visitor already checked out');
    }
    if (visitor.status === 'cancelled') {
      throw new BadRequestException('Cannot check in a cancelled visitor');
    }
    visitor.status = 'checked_in';
    visitor.checkedInAt = new Date();
    visitor.checkInBy = dto.checkInBy ?? this.actorName(actor);
    visitor.badgeIssued = dto.badgeIssued ?? false;
    if (dto.badgeNumber) visitor.badgeNumber = dto.badgeNumber;
    const saved = await this.visitorRepo.save(visitor);
    await this.audit(actor, orgId, 'visitor.checked_in', VISITOR_RESOURCE, saved.id, {
      checked_in_by: saved.checkInBy,
    });
    await this.emit(orgId, 'visitor.checked_in', {
      organization_id: orgId,
      visitor_id: saved.id,
      host_email: saved.hostEmail,
    });
    return saved;
  }

  async checkOutVisitor(orgId: string, actor: any, dto: CheckOutVisitorDto) {
    const visitor = await this.getVisitor(orgId, dto.visitorId);
    if (visitor.status === 'checked_out') {
      throw new ConflictException('Visitor already checked out');
    }
    if (visitor.status !== 'checked_in' && visitor.status !== 'in_meeting') {
      throw new BadRequestException('Visitor is not checked in');
    }
    visitor.status = 'checked_out';
    visitor.checkedOutAt = new Date();
    if (dto.notes) visitor.notes = dto.notes;
    const saved = await this.visitorRepo.save(visitor);
    await this.audit(actor, orgId, 'visitor.checked_out', VISITOR_RESOURCE, saved.id, {
      notes: dto.notes,
    });
    await this.emit(orgId, 'visitor.checked_out', {
      organization_id: orgId,
      visitor_id: saved.id,
    });
    return saved;
  }

  /* ================================================================= */
  /* Work orders                                                        */
  /* ================================================================= */

  async listWorkOrders(orgId: string, q: WorkOrderQueryDto) {
    const { page, limit } = windowOf(q);
    const qb = this.workOrderRepo
      .createQueryBuilder('w')
      .where('w.organization_id = :orgId', { orgId });

    if (q.facilityId) qb.andWhere('w.facility_id = :facilityId', { facilityId: q.facilityId });
    if (q.roomId) qb.andWhere('w.room_id = :roomId', { roomId: q.roomId });
    if (q.deskId) qb.andWhere('w.desk_id = :deskId', { deskId: q.deskId });
    if (q.type?.length) qb.andWhere('w.work_order_type IN (:...types)', { types: q.type });
    if (q.priority?.length) qb.andWhere('w.priority IN (:...priorities)', { priorities: q.priority });
    if (q.status?.length) qb.andWhere('w.status IN (:...statuses)', { statuses: q.status });
    if (q.from) qb.andWhere('w.created_at >= :from', { from: new Date(q.from) });
    if (q.to) qb.andWhere('w.created_at <= :to', { to: new Date(q.to) });
    if (q.search?.trim()) {
      const term = `%${q.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('w.title ILIKE :term', { term })
            .orWhere('w.work_order_number ILIKE :term', { term })
            .orWhere('w.description ILIKE :term', { term });
        }),
      );
    }

    const [items, total] = await qb
      .orderBy('w.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async getWorkOrder(orgId: string, id: string) {
    const wo = await this.workOrderRepo.findOne({ where: { id, organizationId: orgId } });
    if (!wo) throw new NotFoundException('Work order not found');
    return wo;
  }

  async createWorkOrder(orgId: string, actor: any, dto: CreateWorkOrderDto) {
    const facility = await this.getFacility(orgId, dto.facilityId);
    if (dto.roomId) await this.getRoom(orgId, dto.roomId);
    if (dto.deskId) await this.getDesk(orgId, dto.deskId);

    const workOrderNumber = await this.nextDocumentNumber(
      this.workOrderRepo,
      orgId,
      'work_order_number',
      'WO',
    );

    const workOrder = this.workOrderRepo.create({
      organizationId: orgId,
      facilityId: facility.id,
      roomId: dto.roomId ?? null,
      deskId: dto.deskId ?? null,
      workOrderNumber,
      title: dto.title.trim(),
      description: dto.description ?? null,
      type: dto.type ?? 'maintenance',
      priority: dto.priority ?? 'medium',
      status: dto.status ?? 'open',
      reportedBy: dto.reportedBy ?? this.actorName(actor),
      reportedByEmail: dto.reportedByEmail ?? actor?.email ?? null,
      assignedTo: dto.assignedTo ?? null,
      assignedToEmail: dto.assignedToEmail ?? null,
      assignedAt: dto.assignedTo ? new Date() : null,
      dueAt: dto.dueAt ? new Date(dto.dueAt) : null,
      estimatedHours: dto.estimatedHours ?? null,
      costEstimate: dto.costEstimate ?? null,
      partsRequired: dto.partsRequired ?? null,
      vendorName: dto.vendorName ?? null,
      vendorContact: dto.vendorContact ?? null,
      isRecurring: dto.isRecurring ?? false,
      recurrenceCron: dto.recurrenceCron ?? null,
      createdBy: this.actorId(actor),
    });
    const saved = await this.workOrderRepo.save(workOrder);
    await this.audit(actor, orgId, 'work_order.created', WORK_ORDER_RESOURCE, saved.id, {
      facility_id: facility.id,
      work_order_number: saved.workOrderNumber,
    });
    await this.emit(orgId, 'work_order.created', {
      organization_id: orgId,
      work_order_id: saved.id,
      facility_id: facility.id,
    });
    return saved;
  }

  async updateWorkOrder(orgId: string, actor: any, id: string, dto: UpdateWorkOrderDto) {
    const wo = await this.getWorkOrder(orgId, id);
    const previousStatus = wo.status;

    if (dto.title !== undefined) wo.title = dto.title.trim();
    if (dto.description !== undefined) wo.description = dto.description;
    if (dto.type !== undefined) wo.type = dto.type;
    if (dto.priority !== undefined) wo.priority = dto.priority;
    if (dto.assignedTo !== undefined) wo.assignedTo = dto.assignedTo;
    if (dto.assignedToEmail !== undefined) wo.assignedToEmail = dto.assignedToEmail;
    if (dto.dueAt !== undefined) wo.dueAt = dto.dueAt ? new Date(dto.dueAt) : null;
    if (dto.estimatedHours !== undefined) wo.estimatedHours = dto.estimatedHours;
    if (dto.actualHours !== undefined) wo.actualHours = dto.actualHours;
    if (dto.costEstimate !== undefined) wo.costEstimate = dto.costEstimate;
    if (dto.costActual !== undefined) wo.costActual = dto.costActual;
    if (dto.resolutionNotes !== undefined) wo.resolutionNotes = dto.resolutionNotes;
    if (dto.partsRequired !== undefined) wo.partsRequired = dto.partsRequired;
    if (dto.vendorName !== undefined) wo.vendorName = dto.vendorName;
    if (dto.vendorContact !== undefined) wo.vendorContact = dto.vendorContact;
    if (dto.isRecurring !== undefined) wo.isRecurring = dto.isRecurring;
    if (dto.recurrenceCron !== undefined) wo.recurrenceCron = dto.recurrenceCron;
    if (dto.startedAt !== undefined) wo.startedAt = dto.startedAt ? new Date(dto.startedAt) : null;
    if (dto.resolvedAt !== undefined) {
      wo.resolvedAt = dto.resolvedAt ? new Date(dto.resolvedAt) : null;
    }
    if (dto.closedAt !== undefined) wo.closedAt = dto.closedAt ? new Date(dto.closedAt) : null;

    if (dto.status !== undefined) {
      if (dto.status === 'in_progress' && !wo.startedAt) wo.startedAt = new Date();
      if (dto.status === 'resolved' && !wo.resolvedAt) wo.resolvedAt = new Date();
      if (dto.status === 'closed' && !wo.closedAt) wo.closedAt = new Date();
      wo.status = dto.status;
    }

    const saved = await this.workOrderRepo.save(wo);
    await this.audit(actor, orgId, 'work_order.updated', WORK_ORDER_RESOURCE, saved.id, {
      previous_status: previousStatus,
      status: saved.status,
    });
    await this.emit(orgId, 'work_order.updated', {
      organization_id: orgId,
      work_order_id: saved.id,
      previous_status: previousStatus,
      status: saved.status,
    });
    return saved;
  }

  async assignWorkOrder(orgId: string, actor: any, dto: AssignWorkOrderDto) {
    const wo = await this.getWorkOrder(orgId, dto.workOrderId);
    if (wo.status === 'closed' || wo.status === 'cancelled') {
      throw new ConflictException(`Work order is already ${wo.status}`);
    }
    wo.status = 'assigned';
    wo.assignedTo = dto.assignedTo.trim();
    wo.assignedToEmail = dto.assignedToEmail.trim();
    wo.assignedAt = new Date();
    const saved = await this.workOrderRepo.save(wo);
    await this.audit(actor, orgId, 'work_order.assigned', WORK_ORDER_RESOURCE, saved.id, {
      assigned_to: saved.assignedTo,
    });
    await this.emit(orgId, 'work_order.assigned', {
      organization_id: orgId,
      work_order_id: saved.id,
      assigned_to: saved.assignedTo,
    });
    return saved;
  }

  /* ================================================================= */
  /* Assets                                                             */
  /* ================================================================= */

  async listAssets(orgId: string, q: FacilityAssetQueryDto) {
    const { page, limit } = windowOf(q);
    const qb = this.assetRepo
      .createQueryBuilder('a')
      .where('a.organization_id = :orgId', { orgId });

    if (q.facilityId) qb.andWhere('a.facility_id = :facilityId', { facilityId: q.facilityId });
    if (q.roomId) qb.andWhere('a.room_id = :roomId', { roomId: q.roomId });
    if (q.deskId) qb.andWhere('a.desk_id = :deskId', { deskId: q.deskId });
    if (q.condition?.length) qb.andWhere('a.condition IN (:...conditions)', { conditions: q.condition });
    if (q.status?.length) qb.andWhere('a.status IN (:...statuses)', { statuses: q.status });
    if (q.warrantyExpiryFrom) {
      qb.andWhere('a.warranty_expiry >= :from', { from: q.warrantyExpiryFrom });
    }
    if (q.warrantyExpiryTo) {
      qb.andWhere('a.warranty_expiry <= :to', { to: q.warrantyExpiryTo });
    }
    if (q.search?.trim()) {
      const term = `%${q.search.trim()}%`;
      qb.andWhere(
        new Brackets((sub) => {
          sub
            .where('a.asset_tag ILIKE :term', { term })
            .orWhere('a.name ILIKE :term', { term })
            .orWhere('a.serial_number ILIKE :term', { term });
        }),
      );
    }

    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { items, total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) };
  }

  async getAsset(orgId: string, id: string) {
    const asset = await this.assetRepo.findOne({ where: { id, organizationId: orgId } });
    if (!asset) throw new NotFoundException('Asset not found');
    return asset;
  }

  async createAsset(orgId: string, actor: any, dto: CreateFacilityAssetDto) {
    const facility = await this.getFacility(orgId, dto.facilityId);
    if (dto.roomId) await this.getRoom(orgId, dto.roomId);
    if (dto.deskId) await this.getDesk(orgId, dto.deskId);

    const assetTag = dto.assetTag.trim();
    const existing = await this.assetRepo.findOne({
      where: { organizationId: orgId, facilityId: facility.id, assetTag },
    });
    if (existing) throw new ConflictException('Asset tag already exists in this facility');

    const asset = this.assetRepo.create({
      organizationId: orgId,
      facilityId: facility.id,
      roomId: dto.roomId ?? null,
      deskId: dto.deskId ?? null,
      assetTag,
      name: dto.name.trim(),
      description: dto.description ?? null,
      category: dto.category ?? null,
      condition: dto.condition ?? 'good',
      status: dto.status ?? 'available',
      manufacturer: dto.manufacturer ?? null,
      model: dto.model ?? null,
      serialNumber: dto.serialNumber ?? null,
      purchaseDate: dto.purchaseDate ?? null,
      purchaseCost: dto.purchaseCost ?? null,
      warrantyExpiry: dto.warrantyExpiry ?? null,
      assignedTo: dto.assignedTo ?? null,
      assignedToEmail: dto.assignedToEmail ?? null,
      assignedAt: dto.assignedAt ? new Date(dto.assignedAt) : null,
      nextMaintenanceDue: dto.nextMaintenanceDue
        ? new Date(dto.nextMaintenanceDue)
        : null,
      photoUrl: dto.photoUrl ?? null,
      locationNotes: dto.locationNotes ?? null,
      createdBy: this.actorId(actor),
    });
    const saved = await this.assetRepo.save(asset);
    await this.audit(actor, orgId, 'asset.created', ASSET_RESOURCE, saved.id, {
      facility_id: facility.id,
      asset_tag: saved.assetTag,
    });
    await this.emit(orgId, 'asset.created', {
      organization_id: orgId,
      asset_id: saved.id,
      facility_id: facility.id,
    });
    return saved;
  }

  async updateAsset(orgId: string, actor: any, id: string, dto: UpdateFacilityAssetDto) {
    const asset = await this.getAsset(orgId, id);
    if (dto.assetTag && dto.assetTag.trim() !== asset.assetTag) {
      const dup = await this.assetRepo.findOne({
        where: {
          organizationId: orgId,
          facilityId: asset.facilityId,
          assetTag: dto.assetTag.trim(),
        },
      });
      if (dup) throw new ConflictException('Asset tag already exists in this facility');
    }

    if (dto.roomId !== undefined) asset.roomId = dto.roomId || null;
    if (dto.deskId !== undefined) asset.deskId = dto.deskId || null;
    if (dto.assetTag !== undefined) asset.assetTag = dto.assetTag.trim();
    if (dto.name !== undefined) asset.name = dto.name.trim();
    if (dto.description !== undefined) asset.description = dto.description;
    if (dto.category !== undefined) asset.category = dto.category;
    if (dto.condition !== undefined) asset.condition = dto.condition;
    if (dto.status !== undefined) asset.status = dto.status;
    if (dto.manufacturer !== undefined) asset.manufacturer = dto.manufacturer;
    if (dto.model !== undefined) asset.model = dto.model;
    if (dto.serialNumber !== undefined) asset.serialNumber = dto.serialNumber;
    if (dto.purchaseDate !== undefined) asset.purchaseDate = dto.purchaseDate;
    if (dto.purchaseCost !== undefined) asset.purchaseCost = dto.purchaseCost;
    if (dto.warrantyExpiry !== undefined) asset.warrantyExpiry = dto.warrantyExpiry;
    if (dto.assignedTo !== undefined) asset.assignedTo = dto.assignedTo;
    if (dto.assignedToEmail !== undefined) asset.assignedToEmail = dto.assignedToEmail;
    if (dto.assignedAt !== undefined) {
      asset.assignedAt = dto.assignedAt ? new Date(dto.assignedAt) : null;
    }
    if (dto.lastMaintenanceAt !== undefined) {
      asset.lastMaintenanceAt = dto.lastMaintenanceAt ? new Date(dto.lastMaintenanceAt) : null;
    }
    if (dto.nextMaintenanceDue !== undefined) {
      asset.nextMaintenanceDue = dto.nextMaintenanceDue
        ? new Date(dto.nextMaintenanceDue)
        : null;
    }
    if (dto.photoUrl !== undefined) asset.photoUrl = dto.photoUrl;
    if (dto.locationNotes !== undefined) asset.locationNotes = dto.locationNotes;

    const saved = await this.assetRepo.save(asset);
    await this.audit(actor, orgId, 'asset.updated', ASSET_RESOURCE, saved.id, dto as Record<string, unknown>);
    await this.emit(orgId, 'asset.updated', { organization_id: orgId, asset_id: saved.id });
    return saved;
  }

  async assignAsset(orgId: string, actor: any, dto: AssignAssetDto) {
    const asset = await this.getAsset(orgId, dto.assetId);
    if (asset.status === 'retired' || asset.status === 'lost') {
      throw new BadRequestException(`A ${asset.status} asset cannot be assigned`);
    }
    asset.status = 'in_use';
    asset.assignedTo = dto.assignedTo.trim();
    asset.assignedToEmail = dto.assignedToEmail.trim();
    asset.assignedAt = new Date();
    const saved = await this.assetRepo.save(asset);
    await this.audit(actor, orgId, 'asset.assigned', ASSET_RESOURCE, saved.id, {
      assigned_to: saved.assignedTo,
    });
    await this.emit(orgId, 'asset.assigned', {
      organization_id: orgId,
      asset_id: saved.id,
      assigned_to: saved.assignedTo,
    });
    return saved;
  }

  /* ================================================================= */
  /* Analytics                                                          */
  /* ================================================================= */

  async getSummary(orgId: string) {
    const [
      facilities,
      activeFacilities,
      rooms,
      bookableRooms,
      desks,
      availableDesks,
      assignedDesks,
      visitors,
      checkedInVisitors,
      bookings,
      workOrders,
      openWorkOrders,
      assets,
    ] = await Promise.all([
      this.facilityRepo.count({ where: { organizationId: orgId } }),
      this.facilityRepo.count({ where: { organizationId: orgId, status: 'active' } }),
      this.roomRepo.count({ where: { organizationId: orgId } }),
      this.roomRepo.count({ where: { organizationId: orgId, isBookable: true } }),
      this.deskRepo.count({ where: { organizationId: orgId } }),
      this.deskRepo.count({ where: { organizationId: orgId, status: 'available' } }),
      this.deskRepo.count({ where: { organizationId: orgId, status: 'assigned' } }),
      this.visitorRepo.count({ where: { organizationId: orgId } }),
      this.visitorRepo.count({ where: { organizationId: orgId, status: 'checked_in' } }),
      this.bookingRepo.count({ where: { organizationId: orgId } }),
      this.workOrderRepo.count({ where: { organizationId: orgId } }),
      this.workOrderRepo.count({
        where: { organizationId: orgId, status: 'open' },
      }),
      this.assetRepo.count({ where: { organizationId: orgId } }),
    ]);

    const [workOrderRows, assetRows, deskRows] = await Promise.all([
      this.workOrderRepo.find({ where: { organizationId: orgId } }),
      this.assetRepo.find({ where: { organizationId: orgId } }),
      this.deskRepo.find({ where: { organizationId: orgId } }),
    ]);

    const sla = workOrderSla(
      workOrderRows.map((wo) => ({
        status: wo.status,
        priority: wo.priority,
        created_at: wo.createdAt,
        started_at: wo.startedAt,
        resolved_at: wo.resolvedAt,
        due_at: wo.dueAt,
        estimated_cost: wo.costEstimate,
        cost_actual: wo.costActual,
        estimated_hours: wo.estimatedHours,
        actual_hours: wo.actualHours,
      })),
    );
    const availability = assetAvailability(
      assetRows.map((asset) => ({
        status: asset.status,
        condition: asset.condition,
        purchase_cost: asset.purchaseCost,
        warranty_expiry: asset.warrantyExpiry,
        next_maintenance_due: asset.nextMaintenanceDue,
      })),
    );

    const byPriority: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    for (const wo of workOrderRows) {
      byPriority[wo.priority] = (byPriority[wo.priority] || 0) + 1;
      byStatus[wo.status] = (byStatus[wo.status] || 0) + 1;
    }

    const topPriority = [...workOrderRows]
      .filter((wo) => wo.status !== 'closed' && wo.status !== 'cancelled')
      .map((wo) => ({
        id: wo.id,
        work_order_number: wo.workOrderNumber,
        title: wo.title,
        priority: wo.priority,
        status: wo.status,
        due_at: wo.dueAt,
        score: workOrderPriorityScore({
          status: wo.status,
          priority: wo.priority,
          due_at: wo.dueAt,
        }),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    return {
      organization_id: orgId,
      facilities: {
        total: facilities,
        active: activeFacilities,
      },
      rooms: {
        total: rooms,
        bookable: bookableRooms,
      },
      desks: {
        total: desks,
        available: availableDesks,
        assigned: assignedDesks,
        utilisation_pct: deskUtilisation(deskRows as any),
      },
      visitors: {
        total: visitors,
        checked_in: checkedInVisitors,
      },
      bookings: {
        total: bookings,
      },
      work_orders: {
        total: workOrders,
        open: openWorkOrders,
        overdue: sla.overdue,
        compliance_pct: sla.compliance_pct,
        avg_resolution_hours: sla.avg_resolution_hours,
        estimated_cost_total: sla.estimated_cost_total,
        actual_cost_total: sla.actual_cost_total,
        cost_variance: sla.cost_variance,
        by_priority: byPriority,
        by_status: byStatus,
        top_priority: topPriority,
      },
      assets: {
        total: assets,
        operational: availability.operational,
        faulty: availability.faulty,
        under_maintenance: availability.under_maintenance,
        availability_pct: availability.availability_pct,
        warranty_expired: availability.warranty_expired,
        maintenance_overdue: availability.maintenance_overdue,
        book_value: availability.book_value,
      },
      generated_at: new Date().toISOString(),
    };
  }

  /**
   * Cross-sectional facility utilisation report. Groups spaces by facility and
   * compares occupied capacity against the installed capacity.
   */
  async facilityUtilisation(orgId: string) {
    const facilities = await this.facilityRepo.find({
      where: { organizationId: orgId },
      order: { name: 'ASC' },
    });
    const [rooms, desks, workOrders] = await Promise.all([
      this.roomRepo.find({ where: { organizationId: orgId } }),
      this.deskRepo.find({ where: { organizationId: orgId } }),
      this.workOrderRepo.find({ where: { organizationId: orgId } }),
    ]);

    const rows = facilities.map((facility) => {
      const facilityRooms = rooms.filter((room) => room.facilityId === facility.id);
      const facilityDesks = desks.filter((desk) =>
        facilityRooms.some((room) => room.id === desk.roomId),
      );
      const facilityOrders = workOrders.filter((wo) => wo.facilityId === facility.id);
      const openOrders = facilityOrders.filter(
        (wo) => wo.status !== 'closed' && wo.status !== 'cancelled',
      );
      const overdueOrders = openOrders.filter((wo) => {
        const due = toDate(wo.dueAt);
        return !!due && due.getTime() < Date.now();
      });
      const capacity = facilityRooms.reduce((sum, room) => sum + room.capacity, 0);
      const occupiedDesks = facilityDesks.filter(
        (desk) => desk.status === 'assigned' || desk.status === 'occupied',
      ).length;
      return {
        facility_id: facility.id,
        facility_name: facility.name,
        facility_code: facility.code,
        status: facility.status,
        rooms: facilityRooms.length,
        desks: facilityDesks.length,
        desks_occupied: occupiedDesks,
        desk_utilisation_pct: deskUtilisation(facilityDesks as any),
        room_capacity: capacity,
        open_work_orders: openOrders.length,
        overdue_work_orders: overdueOrders.length,
      };
    });

    return {
      facilities: rows,
      totals: {
        facilities: rows.length,
        rooms: rows.reduce((sum, row) => sum + row.rooms, 0),
        desks: rows.reduce((sum, row) => sum + row.desks, 0),
        open_work_orders: rows.reduce((sum, row) => sum + row.open_work_orders, 0),
        overdue_work_orders: rows.reduce((sum, row) => sum + row.overdue_work_orders, 0),
        avg_desk_utilisation_pct: round2(
          rows.length
            ? rows.reduce((sum, row) => sum + row.desk_utilisation_pct, 0) / rows.length
            : 0,
        ),
      },
      generated_at: new Date().toISOString(),
    };
  }

  /**
   * Maintenance spend roll-up per facility, used for cost control reporting.
   */
  async maintenanceSpend(orgId: string) {
    const workOrders = await this.workOrderRepo.find({ where: { organizationId: orgId } });
    const facilities = await this.facilityRepo.find({ where: { organizationId: orgId } });

    const byFacility = new Map<
      string,
      { facility_id: string; facility_name: string; orders: number; estimated: number; actual: number }
    >();

    for (const facility of facilities) {
      byFacility.set(facility.id, {
        facility_id: facility.id,
        facility_name: facility.name,
        orders: 0,
        estimated: 0,
        actual: 0,
      });
    }

    for (const wo of workOrders) {
      const row = byFacility.get(wo.facilityId) ?? {
        facility_id: wo.facilityId,
        facility_name: 'Unknown facility',
        orders: 0,
        estimated: 0,
        actual: 0,
      };
      row.orders += 1;
      row.estimated += toNumber(wo.costEstimate);
      row.actual += toNumber(wo.costActual);
      byFacility.set(wo.facilityId, row);
    }

    const rows = [...byFacility.values()]
      .map((row) => ({
        ...row,
        estimated: round2(row.estimated),
        actual: round2(row.actual),
        variance: round2(row.actual - row.estimated),
        variance_pct:
          row.estimated > 0 ? round2(((row.actual - row.estimated) / row.estimated) * 100) : null,
      }))
      .sort((a, b) => b.actual - a.actual);

    return {
      by_facility: rows,
      total_estimated: round2(rows.reduce((sum, row) => sum + row.estimated, 0)),
      total_actual: round2(rows.reduce((sum, row) => sum + row.actual, 0)),
      generated_at: new Date().toISOString(),
    };
  }
}
