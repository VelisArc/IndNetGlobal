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
import { AuditService } from '../audit/audit.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  Facility,
  FacilityStatus,
  FacilityType,
  FacilitySpace,
  FacilitySpaceStatus,
  FacilitySpaceType,
  FacilityWorkOrder,
  FacilityWoStatus,
  FacilityWoPriority,
  FacilityWoType,
  FacilityAsset,
  FacilityAssetStatus,
  FacilityAssetType,
  FacilityPreventiveMaintenance,
  FacilityPmStatus,
  FacilityPmFrequency,
  FacilityVendor,
  FacilityVendorStatus,
  FacilityVendorType,
  FACILITY_STATUSES,
  FACILITY_TYPES,
  FACILITY_SPACE_STATUS,
  FACILITY_SPACE_TYPE,
  FACILITY_WO_PRIORITY,
  FACILITY_WO_STATUS,
  FACILITY_WO_TYPE,
  FACILITY_ASSET_STATUS,
  FACILITY_ASSET_TYPE,
  FACILITY_PM_FREQUENCY,
  FACILITY_PM_STATUS,
  FACILITY_VENDOR_STATUS,
  FACILITY_VENDOR_TYPE,
} from './entities';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
import {
  spaceUtilization,
  workOrderSla,
  costSummary,
  assetAvailability,
  pmOverdueCount,
} from './facility-math.util';
import {
  optionalDate,
  optionalUuid,
  parseBoundedInt,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
} from '../utils/validation.util';

const MAX_ROWS = 500;

export interface FacilityActor {
  id: string;
  organization_id: string;
}

type LooseBody = Record<string, any>;

/**
 * Operations surface for the facility domain.
 *
 * Serves `/api/v1/private/facilities` and owns the operational concepts that
 * sit alongside the workplace services surface: facility zones/spaces,
 * preventive maintenance plans and vendor contracts.
 */
@Injectable()
export class FacilityService {
  private readonly logger = new Logger(FacilityService.name);

  constructor(
    @InjectRepository(Facility)
    private readonly facilities: Repository<Facility>,
    @InjectRepository(FacilitySpace)
    private readonly spaces: Repository<FacilitySpace>,
    @InjectRepository(FacilityWorkOrder)
    private readonly workOrders: Repository<FacilityWorkOrder>,
    @InjectRepository(FacilityAsset)
    private readonly assets: Repository<FacilityAsset>,
    @InjectRepository(FacilityPreventiveMaintenance)
    private readonly pmPlans: Repository<FacilityPreventiveMaintenance>,
    @InjectRepository(FacilityVendor)
    private readonly vendors: Repository<FacilityVendor>,
    private readonly audit: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  private async emit(org: string, topic: string, data: Record<string, unknown>): Promise<void> {
    try {
      await this.webhooks?.dispatchEvent(org, topic, data);
    } catch (error) {
      this.logger.warn(`Facility event ${topic} could not be dispatched: ${String(error)}`);
    }
  }

  private async log(
    actor: FacilityActor,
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
      this.logger.warn(`Facility audit ${action} failed: ${String(error)}`);
    }
  }

  private async nextNumber(
    repo: Repository<any>,
    organizationId: string,
    field: string,
    prefix: string,
  ): Promise<string> {
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count = await repo
      .createQueryBuilder('e')
      .where('e.organization_id = :organizationId', { organizationId })
      .andWhere(`e.${field} LIKE :pattern`, { pattern: `${prefix}-${stamp}-%` })
      .getCount();
    return `${prefix}-${stamp}-${String(count + 1).padStart(4, '0')}`;
  }

  /* ===================== Facilities ===================== */

  async listFacilities(org: string, status?: FacilityStatus): Promise<Facility[]> {
    const qb = this.facilities
      .createQueryBuilder('f')
      .where('f.organization_id = :org', { org })
      .orderBy('f.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('f.status = :status', { status });
    return qb.getMany();
  }

  async getFacility(org: string, id: string): Promise<Facility> {
    requireUuid(id, 'facility_id');
    const facility = await this.facilities.findOne({ where: { id, organizationId: org } });
    if (!facility) throw new NotFoundException('Facility not found');
    return facility;
  }

  async createFacility(actor: FacilityActor, body: LooseBody): Promise<Facility> {
    requireFields(body, ['code', 'name', 'type'], 'facility');
    const code = requireString(body.code, 'code', {
      required: true,
      min: 2,
      max: 40,
    }) as string;
    const existing = await this.facilities.findOne({
      where: { organizationId: actor.organization_id, code },
    });
    if (existing) throw new ConflictException('A facility with this code already exists');

    if (body.isHeadquarters === true || body.isHeadquarters === 'true') {
      const hqCount = await this.facilities.count({
        where: { organizationId: actor.organization_id, isHeadquarters: true },
      });
      if (hqCount > 0) {
        throw new ConflictException('Another facility is already marked as headquarters');
      }
    }

    const facility = this.facilities.create({
      organizationId: actor.organization_id,
      code,
      name: requireString(body.name, 'name', { required: true, min: 2, max: 160 }) as string,
      description: requireString(body.description, 'description', { max: 2000 }) ?? null,
      type: requireEnum(body.type, 'type', FACILITY_TYPES),
      status: requireEnum(body.status || 'active', 'status', FACILITY_STATUSES),
      streetAddress: requireString(body.streetAddress, 'streetAddress', { max: 2000 }) ?? null,
      city: requireString(body.city, 'city', { max: 120 }) ?? null,
      stateProvince: requireString(body.stateProvince, 'stateProvince', { max: 120 }) ?? null,
      postalCode: requireString(body.postalCode, 'postalCode', { max: 40 }) ?? null,
      country: requireString(body.country, 'country', { max: 80 }) ?? null,
      timezone: requireString(body.timezone, 'timezone', { max: 80 }) ?? null,
      phone: requireString(body.phone, 'phone', { max: 40 }) ?? null,
      email: requireString(body.email, 'email', { max: 160 }) ?? null,
      siteManager: requireString(body.siteManager, 'siteManager', { max: 160 }) ?? null,
      totalFloorArea: requireString(body.totalFloorArea, 'totalFloorArea', { max: 40 }) ?? null,
      operatingHours: requireString(body.operatingHours, 'operatingHours', { max: 2000 }) ?? null,
      isHeadquarters: body.isHeadquarters === true || body.isHeadquarters === 'true',
      createdBy: actor.id,
    });
    const saved = await this.facilities.save(facility);
    await this.log(actor, 'facility.created', 'facility_facilities', saved.id, {
      code: saved.code,
    });
    await this.emit(actor.organization_id, 'facility.created', {
      facility_id: saved.id,
      code: saved.code,
    });
    return saved;
  }

  async updateFacility(actor: FacilityActor, id: string, body: LooseBody): Promise<Facility> {
    const facility = await this.getFacility(actor.organization_id, id);
    const changes = pickDefined<Facility>(body, [
      'name',
      'description',
      'type',
      'status',
      'streetAddress',
      'city',
      'stateProvince',
      'postalCode',
      'country',
      'timezone',
      'phone',
      'email',
      'siteManager',
      'totalFloorArea',
      'operatingHours',
      'isHeadquarters',
    ]);
    if (changes.code !== undefined) {
      const code = requireString(changes.code, 'code', { required: true, min: 2, max: 40 }) as string;
      const dup = await this.facilities.findOne({
        where: { organizationId: actor.organization_id, code },
      });
      if (dup && dup.id !== facility.id) {
        throw new ConflictException('A facility with this code already exists');
      }
      facility.code = code;
    }
    if (changes.type !== undefined) {
      facility.type = requireEnum(changes.type, 'type', FACILITY_TYPES);
    }
    if (changes.status !== undefined) {
      facility.status = requireEnum(changes.status, 'status', FACILITY_STATUSES);
    }
    if (changes.isHeadquarters === true && !facility.isHeadquarters) {
      const hqCount = await this.facilities.count({
        where: { organizationId: actor.organization_id, isHeadquarters: true },
      });
      if (hqCount > 0) {
        throw new ConflictException('Another facility is already marked as headquarters');
      }
    }
    Object.assign(facility, changes);
    const saved = await this.facilities.save(facility);
    await this.log(actor, 'facility.updated', 'facility_facilities', saved.id, {
      fields: Object.keys(changes),
    });
    return saved;
  }

  async removeFacility(actor: FacilityActor, id: string): Promise<void> {
    const facility = await this.getFacility(actor.organization_id, id);
    const [roomCount, assetCount] = await Promise.all([
      this.spaces.count({ where: { organization_id: actor.organization_id, facility_id: id } }),
      this.assets.count({ where: { organizationId: actor.organization_id, facilityId: id } }),
    ]);
    if (roomCount > 0 || assetCount > 0) {
      throw new BadRequestException(
        'Cannot delete a facility that still has spaces or assets attached',
      );
    }
    await this.facilities.remove(facility);
    await this.log(actor, 'facility.deleted', 'facility_facilities', id, {
      code: facility.code,
    });
  }

  /* ===================== Spaces ===================== */

  async listSpaces(org: string, facilityId?: string, status?: FacilitySpaceStatus): Promise<FacilitySpace[]> {
    const qb = this.spaces
      .createQueryBuilder('s')
      .where('s.organization_id = :org', { org })
      .orderBy('s.created_at', 'DESC')
      .take(MAX_ROWS);
    if (facilityId) qb.andWhere('s.facility_id = :facilityId', { facilityId });
    if (status) qb.andWhere('s.status = :status', { status });
    return qb.getMany();
  }

  async createSpace(actor: FacilityActor, body: LooseBody): Promise<FacilitySpace> {
    requireFields(body, ['facility_id', 'space_code', 'space_name', 'space_type'], 'space');
    requireUuid(body.facility_id, 'facility_id');
    await this.getFacility(actor.organization_id, body.facility_id);
    const code = requireString(body.space_code, 'space_code', { required: true, min: 2, max: 60 }) as string;
    const existing = await this.spaces.findOne({
      where: { organization_id: actor.organization_id, facility_id: body.facility_id, space_code: code },
    });
    if (existing) throw new ConflictException('A space with this code already exists in this facility');

    const area = requireNumber(body.area_sqm, 'area_sqm', { min: 0 }) || 0;
    const minTemp = requireNumber(body.min_temperature_c, 'min_temperature_c', { min: -50, max: 50 }) || 0;
    const maxTemp = requireNumber(body.max_temperature_c, 'max_temperature_c', { min: -50, max: 50 }) || 0;
    if (maxTemp < minTemp) throw new BadRequestException('max_temperature_c must be >= min_temperature_c');

    const space = this.spaces.create({
      organization_id: actor.organization_id,
      facility_id: body.facility_id,
      space_code: code,
      space_name: requireString(body.space_name, 'space_name', { required: true, min: 2, max: 200 }) as string,
      space_type: requireEnum(body.space_type, 'space_type', FACILITY_SPACE_TYPE),
      status: requireEnum(body.status || 'available', 'status', FACILITY_SPACE_STATUS),
      area_sqm: area,
      capacity: parseBoundedInt(body.capacity, 0, 0, 100000),
      min_temperature_c: minTemp,
      max_temperature_c: maxTemp,
      attributes: typeof body.attributes === 'string' ? JSON.parse(body.attributes || '{}') : (body.attributes || {}),
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.spaces.save(space);
    await this.log(actor, 'facility.space.created', 'facility_spaces', saved.id, { space_code: saved.space_code });
    await this.emit(actor.organization_id, 'facility.space.created', { space_id: saved.id, facility_id: saved.facility_id });
    return saved;
  }

  /* ===================== Work Orders ===================== */

  async listWorkOrders(org: string, status?: FacilityWoStatus): Promise<FacilityWorkOrder[]> {
    const qb = this.workOrders
      .createQueryBuilder('w')
      .where('w.organization_id = :org', { org })
      .orderBy('w.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('w.status = :status', { status });
    return qb.getMany();
  }

  async createWorkOrder(actor: FacilityActor, body: LooseBody): Promise<FacilityWorkOrder> {
    requireFields(body, ['facility_id', 'title', 'type'], 'work order');
    requireUuid(body.facility_id, 'facility_id');
    await this.getFacility(actor.organization_id, body.facility_id);

    const workOrderNumber = await this.nextNumber(
      this.workOrders,
      actor.organization_id,
      'work_order_number',
      'WO',
    );

    const workOrder = this.workOrders.create({
      organizationId: actor.organization_id,
      facilityId: body.facility_id,
      roomId: typeof body.roomId === 'string' && UUID_RE.test(body.roomId) ? body.roomId : null,
      deskId: typeof body.deskId === 'string' && UUID_RE.test(body.deskId) ? body.deskId : null,
      workOrderNumber,
      title: requireString(body.title, 'title', { required: true, min: 2, max: 200 }) as string,
      description: requireString(body.description, 'description', { max: 2000 }) ?? null,
      type: requireEnum(body.type, 'type', FACILITY_WO_TYPE),
      priority: requireEnum(body.priority || 'medium', 'priority', FACILITY_WO_PRIORITY),
      status: requireEnum(body.status || 'open', 'status', FACILITY_WO_STATUS),
      reportedBy: requireString(body.reportedBy, 'reportedBy', { max: 160 }) ?? null,
      reportedByEmail: requireString(body.reportedByEmail, 'reportedByEmail', { max: 160 }) ?? null,
      assignedTo: requireString(body.assignedTo, 'assignedTo', { max: 160 }) ?? null,
      assignedToEmail: requireString(body.assignedToEmail, 'assignedToEmail', { max: 160 }) ?? null,
      assignedAt: optionalDate(body.assignedAt, 'assignedAt') ? new Date(body.assignedAt) : null,
      dueAt: optionalDate(body.dueAt, 'dueAt') ? new Date(body.dueAt) : null,
      estimatedHours: requireString(body.estimatedHours, 'estimatedHours', { max: 40 }) ?? null,
      actualHours: requireString(body.actualHours, 'actualHours', { max: 40 }) ?? null,
      costEstimate: requireString(body.costEstimate, 'costEstimate', { max: 40 }) ?? null,
      costActual: requireString(body.costActual, 'costActual', { max: 40 }) ?? null,
      resolutionNotes: requireString(body.resolutionNotes, 'resolutionNotes', { max: 4000 }) ?? null,
      partsRequired: requireString(body.partsRequired, 'partsRequired', { max: 4000 }) ?? null,
      vendorName: requireString(body.vendorName, 'vendorName', { max: 160 }) ?? null,
      vendorContact: requireString(body.vendorContact, 'vendorContact', { max: 160 }) ?? null,
      isRecurring: body.isRecurring === true || body.isRecurring === 'true',
      recurrenceCron: requireString(body.recurrenceCron, 'recurrenceCron', { max: 80 }) ?? null,
      createdBy: actor.id,
    });
    const saved = await this.workOrders.save(workOrder);
    await this.log(actor, 'facility.work_order.created', 'facility_work_orders', saved.id, {
      work_order_number: saved.workOrderNumber,
    });
    await this.emit(actor.organization_id, 'facility.work_order.created', {
      work_order_id: saved.id,
      work_order_number: saved.workOrderNumber,
    });
    return saved;
  }

  async transitionWorkOrder(
    actor: FacilityActor,
    id: string,
    status: FacilityWoStatus,
  ): Promise<FacilityWorkOrder> {
    requireUuid(id, 'work_order_id');
    const wo = await this.workOrders.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!wo) throw new NotFoundException('Work order not found');
    const next = requireEnum(status, 'status', FACILITY_WO_STATUS);
    if (next === wo.status) throw new ConflictException(`Work order is already ${next}`);
    if (next === 'in_progress' && !wo.startedAt) wo.startedAt = new Date();
    if (next === 'resolved' && !wo.resolvedAt) wo.resolvedAt = new Date();
    if (next === 'closed' && !wo.closedAt) wo.closedAt = new Date();
    const previous = wo.status;
    wo.status = next;
    const saved = await this.workOrders.save(wo);
    await this.log(actor, 'facility.work_order.status_changed', 'facility_work_orders', saved.id, {
      from: previous,
      to: next,
    });
    await this.emit(actor.organization_id, 'facility.work_order.status_changed', {
      work_order_id: saved.id,
      status: next,
    });
    return saved;
  }

  /* ===================== Assets ===================== */

  async listAssets(org: string, facilityId?: string): Promise<FacilityAsset[]> {
    const qb = this.assets
      .createQueryBuilder('a')
      .where('a.organization_id = :org', { org })
      .orderBy('a.created_at', 'DESC')
      .take(MAX_ROWS);
    if (facilityId) qb.andWhere('a.facility_id = :facilityId', { facilityId });
    return qb.getMany();
  }

  async createAsset(actor: FacilityActor, body: LooseBody): Promise<FacilityAsset> {
    requireFields(body, ['facility_id', 'asset_tag', 'name'], 'asset');
    requireUuid(body.facility_id, 'facility_id');
    await this.getFacility(actor.organization_id, body.facility_id);
    const tag = requireString(body.asset_tag, 'asset_tag', { required: true, min: 2, max: 60 }) as string;
    const existing = await this.assets.findOne({
      where: { organizationId: actor.organization_id, facilityId: body.facility_id, assetTag: tag },
    });
    if (existing) throw new ConflictException('A facility asset with this tag already exists in this facility');

    const asset = this.assets.create({
      organizationId: actor.organization_id,
      facilityId: body.facility_id,
      roomId: typeof body.roomId === 'string' && UUID_RE.test(body.roomId) ? body.roomId : null,
      deskId: typeof body.deskId === 'string' && UUID_RE.test(body.deskId) ? body.deskId : null,
      assetTag: tag,
      name: requireString(body.name, 'name', { required: true, min: 2, max: 160 }) as string,
      description: requireString(body.description, 'description', { max: 2000 }) ?? null,
      category: requireString(body.category, 'category', { max: 100 }) ?? null,
      condition: requireEnum(body.condition || 'good', 'condition', ['new', 'good', 'fair', 'poor', 'retired']),
      status: requireEnum(body.status || 'available', 'status', FACILITY_ASSET_STATUS),
      manufacturer: requireString(body.manufacturer, 'manufacturer', { max: 160 }) ?? null,
      model: requireString(body.model, 'model', { max: 160 }) ?? null,
      serialNumber: requireString(body.serialNumber, 'serialNumber', { max: 160 }) ?? null,
      purchaseDate: optionalDate(body.purchaseDate, 'purchaseDate')
        ? new Date(body.purchaseDate).toISOString().slice(0, 10)
        : null,
      purchaseCost: requireString(body.purchaseCost, 'purchaseCost', { max: 40 }) ?? null,
      warrantyExpiry: optionalDate(body.warrantyExpiry, 'warrantyExpiry')
        ? new Date(body.warrantyExpiry).toISOString().slice(0, 10)
        : null,
      assignedTo: requireString(body.assignedTo, 'assignedTo', { max: 160 }) ?? null,
      assignedToEmail: requireString(body.assignedToEmail, 'assignedToEmail', { max: 160 }) ?? null,
      assignedAt: optionalDate(body.assignedAt, 'assignedAt') ? new Date(body.assignedAt) : null,
      nextMaintenanceDue: optionalDate(body.nextMaintenanceDue, 'nextMaintenanceDue')
        ? new Date(body.nextMaintenanceDue)
        : null,
      photoUrl: requireString(body.photoUrl, 'photoUrl', { max: 2000 }) ?? null,
      locationNotes: requireString(body.locationNotes, 'locationNotes', { max: 2000 }) ?? null,
      createdBy: actor.id,
    });
    const saved = await this.assets.save(asset);
    await this.log(actor, 'facility.asset.created', 'facility_assets', saved.id, { asset_tag: saved.assetTag });
    await this.emit(actor.organization_id, 'facility.asset.created', { asset_id: saved.id });
    return saved;
  }

  async updateAsset(actor: FacilityActor, id: string, body: LooseBody): Promise<FacilityAsset> {
    const asset = await this.assets.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Facility asset not found');

    if (body.facility_id !== undefined && body.facility_id !== asset.facilityId) {
      requireUuid(body.facility_id, 'facility_id');
      await this.getFacility(actor.organization_id, body.facility_id);
      asset.facilityId = body.facility_id;
    }
    if (body.asset_tag !== undefined && body.asset_tag !== asset.assetTag) {
      const assetTag = requireString(body.asset_tag, 'asset_tag', { required: true, min: 2, max: 60 }) as string;
      const duplicate = await this.assets.findOne({
        where: { organizationId: actor.organization_id, facilityId: asset.facilityId, assetTag },
      });
      if (duplicate && duplicate.id !== asset.id) {
        throw new ConflictException('A facility asset with this tag already exists in this facility');
      }
      asset.assetTag = assetTag;
    }

    if (body.name !== undefined) asset.name = requireString(body.name, 'name', { required: true, min: 2, max: 160 }) as string;
    if (body.description !== undefined) asset.description = requireString(body.description, 'description', { max: 2000 }) ?? null;
    if (body.category !== undefined) asset.category = requireString(body.category, 'category', { max: 100 }) ?? null;
    if (body.condition !== undefined) asset.condition = requireEnum(body.condition, 'condition', ['new', 'good', 'fair', 'poor', 'retired']);
    if (body.status !== undefined) asset.status = requireEnum(body.status, 'status', FACILITY_ASSET_STATUS);
    if (body.serialNumber !== undefined) asset.serialNumber = requireString(body.serialNumber, 'serialNumber', { max: 160 }) ?? null;
    if (body.purchaseDate !== undefined) asset.purchaseDate = optionalDate(body.purchaseDate, 'purchaseDate') ? new Date(body.purchaseDate).toISOString().slice(0, 10) : null;
    if (body.purchaseCost !== undefined) asset.purchaseCost = requireString(body.purchaseCost, 'purchaseCost', { max: 40 }) ?? null;
    if (body.warrantyExpiry !== undefined) asset.warrantyExpiry = optionalDate(body.warrantyExpiry, 'warrantyExpiry') ? new Date(body.warrantyExpiry).toISOString().slice(0, 10) : null;
    if (body.assignedTo !== undefined) asset.assignedTo = requireString(body.assignedTo, 'assignedTo', { max: 160 }) ?? null;
    if (body.assignedToEmail !== undefined) asset.assignedToEmail = requireString(body.assignedToEmail, 'assignedToEmail', { max: 160 }) ?? null;
    if (body.locationNotes !== undefined) asset.locationNotes = requireString(body.locationNotes, 'locationNotes', { max: 2000 }) ?? null;

    const saved = await this.assets.save(asset);
    await this.log(actor, 'facility.asset.updated', 'facility_assets', saved.id, { changed_fields: Object.keys(body) });
    await this.emit(actor.organization_id, 'facility.asset.updated', { asset_id: saved.id });
    return saved;
  }

  async retireAsset(actor: FacilityActor, id: string): Promise<FacilityAsset> {
    const asset = await this.assets.findOne({
      where: { id, organizationId: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Facility asset not found');
    if (asset.status === 'retired') return asset;

    asset.status = 'retired';
    asset.condition = 'retired';
    const saved = await this.assets.save(asset);
    await this.log(actor, 'facility.asset.retired', 'facility_assets', saved.id, { asset_tag: saved.assetTag });
    await this.emit(actor.organization_id, 'facility.asset.retired', { asset_id: saved.id });
    return saved;
  }

  /* ===================== Preventive Maintenance ===================== */

  async listPmPlans(org: string, status?: FacilityPmStatus): Promise<FacilityPreventiveMaintenance[]> {
    const qb = this.pmPlans
      .createQueryBuilder('p')
      .where('p.organization_id = :org', { org })
      .orderBy('p.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('p.status = :status', { status });
    return qb.getMany();
  }

  async createPmPlan(actor: FacilityActor, body: LooseBody): Promise<FacilityPreventiveMaintenance> {
    requireFields(body, ['plan_name', 'asset_id', 'frequency'], 'PM plan');
    requireUuid(body.asset_id, 'asset_id');
    const asset = await this.assets.findOne({
      where: { id: body.asset_id, organizationId: actor.organization_id },
    });
    if (!asset) throw new NotFoundException('Facility asset not found');

    const plan = this.pmPlans.create({
      organization_id: actor.organization_id,
      plan_name: requireString(body.plan_name, 'plan_name', { required: true, min: 2, max: 120 }) as string,
      description: requireString(body.description, 'description', { max: 1000 }) || '',
      asset_id: body.asset_id,
      frequency: requireEnum(body.frequency, 'frequency', FACILITY_PM_FREQUENCY),
      status: requireEnum(body.status || 'active', 'status', FACILITY_PM_STATUS),
      last_due_date: optionalDate(body.last_due_date, 'last_due_date') ? new Date(body.last_due_date) : null,
      next_due_date: optionalDate(body.next_due_date, 'next_due_date') ? new Date(body.next_due_date) : null,
      last_completed_date: optionalDate(body.last_completed_date, 'last_completed_date')
        ? new Date(body.last_completed_date)
        : null,
      completion_count: parseBoundedInt(body.completion_count, 0, 0, 100000),
      procedure: requireString(body.procedure, 'procedure', { max: 4000 }) || '',
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.pmPlans.save(plan);
    await this.log(actor, 'facility.pm_plan.created', 'facility_preventive_maintenance', saved.id, {
      plan_name: saved.plan_name,
    });
    await this.emit(actor.organization_id, 'facility.pm_plan.created', { plan_id: saved.id });
    return saved;
  }

  /* ===================== Vendors ===================== */

  async listVendors(org: string, status?: FacilityVendorStatus): Promise<FacilityVendor[]> {
    const qb = this.vendors
      .createQueryBuilder('v')
      .where('v.organization_id = :org', { org })
      .orderBy('v.created_at', 'DESC')
      .take(MAX_ROWS);
    if (status) qb.andWhere('v.status = :status', { status });
    return qb.getMany();
  }

  async createVendor(actor: FacilityActor, body: LooseBody): Promise<FacilityVendor> {
    requireFields(body, ['vendor_code', 'vendor_name', 'vendor_type'], 'vendor');
    const code = requireString(body.vendor_code, 'vendor_code', { required: true, min: 2, max: 60 }) as string;
    const existing = await this.vendors.findOne({
      where: { organization_id: actor.organization_id, vendor_code: code },
    });
    if (existing) throw new ConflictException('A vendor with this code already exists');

    const vendor = this.vendors.create({
      organization_id: actor.organization_id,
      vendor_code: code,
      vendor_name: requireString(body.vendor_name, 'vendor_name', { required: true, min: 2, max: 200 }) as string,
      vendor_type: requireEnum(body.vendor_type, 'vendor_type', FACILITY_VENDOR_TYPE),
      status: requireEnum(body.status || 'active', 'status', FACILITY_VENDOR_STATUS),
      contact_name: requireString(body.contact_name, 'contact_name', { max: 120 }) || null,
      contact_email: requireString(body.contact_email, 'contact_email', { max: 120 }) || null,
      contact_phone: requireString(body.contact_phone, 'contact_phone', { max: 120 }) || null,
      address: requireString(body.address, 'address', { max: 2000 }) || '',
      scope_of_work: requireString(body.scope_of_work, 'scope_of_work', { max: 2000 }) || '',
      slas: requireString(body.slas, 'slas', { max: 2000 }) || '',
      contract_start: optionalDate(body.contract_start, 'contract_start') ? new Date(body.contract_start) : null,
      contract_end: optionalDate(body.contract_end, 'contract_end') ? new Date(body.contract_end) : null,
      notes: requireString(body.notes, 'notes', { max: 4000 }) || '',
      created_by: actor.id,
    });
    const saved = await this.vendors.save(vendor);
    await this.log(actor, 'facility.vendor.created', 'facility_vendors', saved.id, { vendor_code: saved.vendor_code });
    await this.emit(actor.organization_id, 'facility.vendor.created', { vendor_id: saved.id });
    return saved;
  }

  /* ===================== Analytics & Summary ===================== */

  async facilitySummary(org: string, facilityId?: string): Promise<Record<string, unknown>> {
    const facilityFilter = facilityId ? { facility_id: facilityId } : {};
    const facilityFilterCamel = facilityId ? { facilityId } : {};
    const [spaces, workOrders, assets, pmPlans] = await Promise.all([
      this.spaces.find({ where: { organization_id: org, ...facilityFilter } }),
      this.workOrders.find({ where: { organizationId: org, ...facilityFilterCamel } }),
      this.assets.find({ where: { organizationId: org, ...facilityFilterCamel } }),
      this.pmPlans.find({ where: { organization_id: org } }),
    ]);

    const totalArea = spaces.reduce((a, b) => a + Number(b.area_sqm || 0), 0);
    const occupiedArea = spaces
      .filter((s) => s.status === 'occupied')
      .reduce((a, b) => a + Number(b.area_sqm || 0), 0);
    const utilization = spaceUtilization(totalArea, totalArea, occupiedArea);
    const sla = workOrderSla(
      workOrders.map((wo) => ({
        status: wo.status,
        priority: wo.priority,
        due_at: wo.dueAt,
        resolved_at: wo.resolvedAt,
        created_at: wo.createdAt,
      })),
    );
    const costs = costSummary(
      workOrders.map((wo) => ({
        costEstimate: wo.costEstimate,
        costActual: wo.costActual,
      })),
    );
    const availability = assetAvailability(
      assets.map((asset) => ({
        status: asset.status,
        condition: asset.condition,
        purchase_cost: asset.purchaseCost,
        warranty_expiry: asset.warrantyExpiry,
        next_maintenance_due: asset.nextMaintenanceDue,
      })),
    );
    const pmOverdue = pmOverdueCount(
      pmPlans.map((plan) => ({ status: plan.status, next_due_date: plan.next_due_date })),
    );

    return {
      total_spaces: spaces.length,
      occupied_spaces: spaces.filter((s) => s.status === 'occupied').length,
      available_spaces: spaces.filter((s) => s.status === 'available').length,
      utilization_pct: utilization.utilization_pct,
      available_area_sqm: utilization.available_area_sqm,
      total_work_orders: sla.total,
      completed_work_orders: sla.completed,
      overdue_work_orders: sla.overdue,
      sla_compliance_pct: sla.compliance_pct,
      avg_resolution_hours: sla.avg_resolution_hours,
      estimated_cost_total: costs.estimated_total,
      actual_cost_total: costs.actual_total,
      cost_variance: costs.variance,
      cost_variance_pct: costs.variance_pct,
      total_assets: availability.total,
      operational_assets: availability.operational,
      faulty_assets: availability.faulty,
      asset_availability_pct: availability.availability_pct,
      pm_plans_active: pmPlans.filter((p) => p.status === 'active').length,
      pm_overdue_count: pmOverdue,
    };
  }

  async summary(org: string): Promise<Record<string, number>> {
    const [
      facilities,
      activeFacilities,
      spaces,
      occupiedSpaces,
      workOrders,
      openWorkOrders,
      assets,
      operationalAssets,
      pmPlans,
      activePmPlans,
      vendors,
      activeVendors,
    ] = await Promise.all([
      this.facilities.count({ where: { organizationId: org } }),
      this.facilities.count({ where: { organizationId: org, status: 'active' } }),
      this.spaces.count({ where: { organization_id: org } }),
      this.spaces.count({ where: { organization_id: org, status: 'occupied' } }),
      this.workOrders.count({ where: { organizationId: org } }),
      this.workOrders.count({ where: { organizationId: org, status: 'open' } }),
      this.assets.count({ where: { organizationId: org } }),
      this.assets.count({ where: { organizationId: org, status: 'in_use' } }),
      this.pmPlans.count({ where: { organization_id: org } }),
      this.pmPlans.count({ where: { organization_id: org, status: 'active' } }),
      this.vendors.count({ where: { organization_id: org } }),
      this.vendors.count({ where: { organization_id: org, status: 'active' } }),
    ]);
    return {
      facilities,
      active_facilities: activeFacilities,
      spaces,
      occupied_spaces: occupiedSpaces,
      work_orders: workOrders,
      open_work_orders: openWorkOrders,
      assets,
      operational_assets: operationalAssets,
      pm_plans: pmPlans,
      active_pm_plans: activePmPlans,
      vendors,
      active_vendors: activeVendors,
    };
  }
}
