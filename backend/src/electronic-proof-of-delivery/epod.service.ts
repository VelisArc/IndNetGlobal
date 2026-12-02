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
import {
  optionalDate,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  EpodDelivery,
  EpodDeliveryStatus,
  EpodDocument,
  EpodException,
  EpodExceptionType,
  EpodPhoto,
  EpodPhotoPurpose,
} from './entities';
import {
  checkGeofence,
  classifyException,
  computeDeliveryPerformance,
  EpodStatus,
  EpodVerificationMethod,
  generateDeliveryCode,
  round2,
  summarizeDeliveries,
  validateCoordinate,
} from './epod-math.util';

const DELIVERY_STATUSES: EpodDeliveryStatus[] = [
  'scheduled', 'out_for_delivery', 'arrived', 'delivered', 'failed', 'exception', 'closed',
];
const EXCEPTION_TYPES: EpodExceptionType[] = [
  'damaged', 'shortage', 'refused', 'weather', 'access_denied', 'address_not_found', 'vehicle_breakdown', 'other',
];
const PHOTO_PURPOSES: EpodPhotoPurpose[] = [
  'proof_of_delivery', 'damage_evidence', 'shortage_evidence', 'location_proof', 'signature_sheet', 'other',
];
const VERIFICATION_METHODS: EpodVerificationMethod[] = ['gps', 'signature', 'photo', 'pin', 'manual'];

const DELIVERY_TRANSITIONS: Record<EpodDeliveryStatus, EpodDeliveryStatus[]> = {
  scheduled: ['out_for_delivery', 'failed', 'closed'],
  out_for_delivery: ['arrived', 'delivered', 'failed', 'exception', 'closed'],
  arrived: ['delivered', 'failed', 'exception', 'closed'],
  delivered: ['closed'],
  failed: ['closed'],
  exception: ['delivered', 'closed'],
  closed: [],
};

@Injectable()
export class EpodService {
  private readonly logger = new Logger(EpodService.name);

  constructor(
    @InjectRepository(EpodDelivery)
    private readonly deliveryRepo: Repository<EpodDelivery>,
    @InjectRepository(EpodPhoto)
    private readonly photoRepo: Repository<EpodPhoto>,
    @InjectRepository(EpodException)
    private readonly exceptionRepo: Repository<EpodException>,
    @InjectRepository(EpodDocument)
    private readonly documentRepo: Repository<EpodDocument>,
    private readonly auditService: AuditService,
    @Optional() private readonly shipment?: any,
    @Optional() private readonly inventory?: any,
  ) {}

  private actorName(actor: any): string {
    return (
      [actor?.first_name, actor?.last_name].filter(Boolean).join(' ').trim() ||
      actor?.email ||
      'Workspace member'
    );
  }

  // ------------------------------------------------------------------
  // Deliveries
  // ------------------------------------------------------------------

  async listDeliveries(orgId: string, filters: { status?: string; q?: string } = {}) {
    const qb = this.deliveryRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });
    if (filters.status && DELIVERY_STATUSES.includes(filters.status as EpodDeliveryStatus)) {
      qb.andWhere('d.status = :status', { status: filters.status });
    }
    if (filters.q?.trim()) {
      const term = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(d.delivery_code) LIKE :term OR LOWER(d.recipient_name) LIKE :term OR LOWER(d.shipment_reference) LIKE :term OR LOWER(d.order_reference) LIKE :term)',
        { term },
      );
    }
    return qb.orderBy('d.created_at', 'DESC').take(200).getMany();
  }

  async getDelivery(orgId: string, id: string): Promise<EpodDelivery> {
    const delivery = await this.deliveryRepo.findOne({ where: { id, organization_id: orgId } });
    if (!delivery) throw new NotFoundException('ePOD delivery not found');
    return delivery;
  }

  async createDelivery(
    actor: any,
    body: {
      shipment_reference?: string;
      order_reference?: string;
      delivery_address: string;
      expected_lat: number;
      expected_lng: number;
      geofence_tolerance_meters?: number;
      scheduled_at?: string;
      driver_name?: string;
      vehicle_id?: string;
      notes?: string;
    },
  ): Promise<EpodDelivery> {
    const orgId = actor.organization_id;
    requireFields(body, ['delivery_address', 'expected_lat', 'expected_lng']);

    const deliveryAddress = requireString(body.delivery_address, 'delivery_address', { min: 5, max: 500 })!;
    const expectedLat = validateCoordinate(body.expected_lat, 'expected_lat');
    const expectedLng = validateCoordinate(body.expected_lng, 'expected_lng');
    const tolerance = requireNumber(body.geofence_tolerance_meters, 'geofence_tolerance_meters', {
      min: 1,
      max: 10_000,
    }) ?? 100;
    const scheduledAt = optionalDate(body.scheduled_at, 'scheduled_at');

    const deliveryCode = generateDeliveryCode();

    const existing = await this.deliveryRepo.findOne({
      where: { organization_id: orgId, delivery_code: deliveryCode },
    });
    if (existing) {
      throw new ConflictException('Delivery code already exists; retry');
    }

    const saved = await this.deliveryRepo.save(
      this.deliveryRepo.create({
        organization_id: orgId,
        delivery_code: deliveryCode,
        shipment_reference: body.shipment_reference ? String(body.shipment_reference).trim() || null : null,
        order_reference: body.order_reference ? String(body.order_reference).trim() || null : null,
        status: 'scheduled',
        delivery_address: deliveryAddress,
        expected_lat: expectedLat,
        expected_lng: expectedLng,
        geofence_tolerance_meters: tolerance,
        scheduled_at: scheduledAt ?? null,
        driver_name: String(body.driver_name || '').trim(),
        vehicle_id: String(body.vehicle_id || '').trim(),
        notes: String(body.notes || '').trim(),
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'epod.delivery_create',
      resource_type: 'epod_delivery',
      resource_id: saved.id,
      metadata: { delivery_code: saved.delivery_code, status: saved.status },
    });

    return saved;
  }

  async updateDeliveryStatus(
    actor: any,
    id: string,
    body: {
      status: EpodDeliveryStatus;
      recorded_lat?: number;
      recorded_lng?: number;
      geofence_verified?: boolean;
      recipient_name?: string;
      recipient_signature?: string;
      verification_method?: EpodVerificationMethod;
      notes?: string;
      version?: number;
    },
  ): Promise<EpodDelivery> {
    const orgId = actor.organization_id;
    const delivery = await this.getDelivery(orgId, id);

    if (body.version !== undefined && Number(body.version) !== delivery.version) {
      throw new ConflictException('Delivery was updated by another member; refresh and retry');
    }

    const status = requireEnum(body.status, 'status', DELIVERY_STATUSES);
    const allowed = DELIVERY_TRANSITIONS[delivery.status];
    if (!allowed.includes(status)) {
      throw new BadRequestException(
        `Cannot transition delivery from ${delivery.status} to ${status}`,
      );
    }

    if (body.recorded_lat !== undefined || body.recorded_lng !== undefined) {
      const lat = body.recorded_lat !== undefined ? validateCoordinate(body.recorded_lat, 'recorded_lat') : delivery.recorded_lat;
      const lng = body.recorded_lng !== undefined ? validateCoordinate(body.recorded_lng, 'recorded_lng') : delivery.recorded_lng;
      if (lat !== null && lng !== null && delivery.expected_lat !== null && delivery.expected_lng !== null) {
        const geofence = checkGeofence(
          delivery.expected_lat,
          delivery.expected_lng,
          lat,
          lng,
          delivery.geofence_tolerance_meters,
        );
        delivery.recorded_lat = lat;
        delivery.recorded_lng = lng;
        delivery.geofence_verified = geofence.inside;
        delivery.geofence_distance_meters = geofence.distanceMeters;
      } else {
        delivery.recorded_lat = lat;
        delivery.recorded_lng = lng;
        delivery.geofence_verified = false;
      }
    } else {
      delivery.geofence_verified = body.geofence_verified ?? delivery.geofence_verified;
    }

    delivery.status = status;
    const now = new Date();
    if (status === 'out_for_delivery') delivery.out_for_delivery_at = now;
    if (status === 'arrived') delivery.arrived_at = now;
    if (status === 'delivered') delivery.delivered_at = now;
    if (status === 'failed') delivery.failed_at = now;

    if (body.recipient_name !== undefined) {
      delivery.recipient_name = String(body.recipient_name).trim();
    }
    if (body.recipient_signature !== undefined) {
      delivery.recipient_signature = String(body.recipient_signature).trim();
      delivery.signature_captured_at = body.recipient_signature ? now.toISOString() : '';
    }
    delivery.notes = String(body.notes || delivery.notes || '').trim();

    delivery.version = (delivery.version || 1) + 1;
    const saved = await this.deliveryRepo.save(delivery);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'epod.delivery_status_update',
      resource_type: 'epod_delivery',
      resource_id: saved.id,
      metadata: { delivery_code: saved.delivery_code, status: saved.status, geofence_verified: saved.geofence_verified },
    });

    await this.dispatchWebhook(orgId, 'epod.delivery_updated', {
      delivery_id: saved.id,
      delivery_code: saved.delivery_code,
      status: saved.status,
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Photos
  // ------------------------------------------------------------------

  async listPhotos(orgId: string, deliveryId: string) {
    return this.photoRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId })
      .andWhere('p.delivery_id = :deliveryId', { deliveryId })
      .orderBy('p.created_at', 'ASC')
      .getMany();
  }

  async addPhoto(
    actor: any,
    deliveryId: string,
    body: {
      purpose: EpodPhotoPurpose;
      file_url: string;
      file_name: string;
      file_size_bytes?: number;
      mime_type?: string;
      caption?: string;
      captured_at?: string;
    },
  ): Promise<EpodPhoto> {
    const orgId = actor.organization_id;
    const delivery = await this.getDelivery(orgId, deliveryId);
    requireFields(body, ['purpose', 'file_url', 'file_name']);

    const purpose = requireEnum(body.purpose, 'purpose', PHOTO_PURPOSES);
    const fileUrl = requireString(body.file_url, 'file_url', { min: 5 })!;
    const fileName = requireString(body.file_name, 'file_name', { min: 1, max: 255 })!;
    const mimeType = String(body.mime_type || 'image/jpeg').trim();
    const fileSize = requireNumber(body.file_size_bytes, 'file_size_bytes', { min: 0 }) ?? 0;
    const caption = String(body.caption || '').trim();
    const capturedAt = optionalDate(body.captured_at, 'captured_at');

    const saved = await this.photoRepo.save(
      this.photoRepo.create({
        organization_id: orgId,
        delivery_id: deliveryId,
        purpose,
        file_url: fileUrl,
        file_name: fileName,
        mime_type: mimeType,
        file_size_bytes: fileSize,
        caption,
        captured_at: capturedAt ?? null,
        captured_by: actor.id || null,
      }),
    );

    delivery.photo_ids = [...(delivery.photo_ids ?? []), saved.id];
    delivery.version = (delivery.version || 1) + 1;
    await this.deliveryRepo.save(delivery);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'epod.photo_add',
      resource_type: 'epod_photo',
      resource_id: saved.id,
      metadata: { delivery_id: deliveryId, purpose: saved.purpose },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Exceptions
  // ------------------------------------------------------------------

  async listExceptions(orgId: string, deliveryId?: string) {
    const qb = this.exceptionRepo
      .createQueryBuilder('e')
      .where('e.organization_id = :orgId', { orgId });
    if (deliveryId) {
      qb.andWhere('e.delivery_id = :deliveryId', { deliveryId });
    }
    return qb.orderBy('e.created_at', 'DESC').getMany();
  }

  async addException(
    actor: any,
    deliveryId: string,
    body: {
      exception_type: EpodExceptionType;
      description: string;
      resolution?: string;
    },
  ): Promise<EpodException> {
    const orgId = actor.organization_id;
    const delivery = await this.getDelivery(orgId, deliveryId);
    requireFields(body, ['exception_type', 'description']);

    const exceptionType = requireEnum(body.exception_type, 'exception_type', EXCEPTION_TYPES);
    const description = requireString(body.description, 'description', { min: 2, max: 1000 })!;
    const resolution = String(body.resolution || '').trim();

    const classified = classifyException(description);
    const type = exceptionType || classified;

    const saved = await this.exceptionRepo.save(
      this.exceptionRepo.create({
        organization_id: orgId,
        delivery_id: deliveryId,
        exception_type: type,
        description,
        resolution,
        resolved: Boolean(resolution),
        resolved_at: resolution ? new Date() : null,
        resolved_by: resolution ? actor.id || null : null,
        created_by: actor.id || null,
      }),
    );

    // Mark the delivery as exception if not already terminal.
    if (
      delivery.status !== 'closed' &&
      delivery.status !== 'failed' &&
      delivery.status !== 'delivered'
    ) {
      delivery.status = 'exception';
      delivery.exception_types = [...new Set([...(delivery.exception_types ?? []), type])];
      delivery.version = (delivery.version || 1) + 1;
      await this.deliveryRepo.save(delivery);
    }

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'epod.exception_add',
      resource_type: 'epod_exception',
      resource_id: saved.id,
      metadata: { delivery_id: deliveryId, exception_type: saved.exception_type },
    });

    await this.dispatchWebhook(orgId, 'epod.exception_added', {
      delivery_id: deliveryId,
      exception_id: saved.id,
      exception_type: saved.exception_type,
    });

    return saved;
  }

  async resolveException(
    actor: any,
    orgId: string,
    id: string,
    body: { resolution: string },
  ): Promise<EpodException> {
    const exception = await this.exceptionRepo.findOne({ where: { id, organization_id: orgId } });
    if (!exception) throw new NotFoundException('ePOD exception not found');
    if (exception.resolved) {
      throw new BadRequestException('Exception is already resolved');
    }
    const resolution = requireString(body.resolution, 'resolution', { min: 2 })!;
    exception.resolution = resolution;
    exception.resolved = true;
    exception.resolved_at = new Date();
    exception.resolved_by = actor.id || null;
    const saved = await this.exceptionRepo.save(exception);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'epod.exception_resolve',
      resource_type: 'epod_exception',
      resource_id: saved.id,
      metadata: { delivery_id: saved.delivery_id },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Documents
  // ------------------------------------------------------------------

  async listDocuments(orgId: string, deliveryId?: string) {
    const qb = this.documentRepo
      .createQueryBuilder('doc')
      .where('doc.organization_id = :orgId', { orgId });
    if (deliveryId) {
      qb.andWhere('doc.delivery_id = :deliveryId', { deliveryId });
    }
    return qb.orderBy('doc.created_at', 'DESC').getMany();
  }

  async generateDocument(
    actor: any,
    deliveryId: string,
    body: { file_url: string; file_name: string; mime_type?: string; checksum_sha256?: string },
  ): Promise<EpodDocument> {
    const orgId = actor.organization_id;
    const delivery = await this.getDelivery(orgId, deliveryId);
    requireFields(body, ['file_url', 'file_name']);

    const existing = await this.documentRepo.findOne({ where: { delivery_id: deliveryId } });
    if (existing) {
      throw new ConflictException('A proof-of-delivery document already exists for this delivery');
    }

    const documentCode = `PODD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Date.now().toString().slice(-5)}`;
    const fileSize = requireNumber(body.checksum_sha256 ? 0 : 0, 'placeholder', { min: 0 });

    const saved = await this.documentRepo.save(
      this.documentRepo.create({
        organization_id: orgId,
        delivery_id: deliveryId,
        document_code: documentCode,
        file_url: requireString(body.file_url, 'file_url', { min: 5 })!,
        file_name: requireString(body.file_name, 'file_name', { min: 1, max: 255 })!,
        mime_type: String(body.mime_type || 'application/pdf').trim(),
        file_size_bytes: 0,
        checksum_sha256: String(body.checksum_sha256 || '').trim(),
        generated_at: new Date(),
        generated_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'epod.document_generate',
      resource_type: 'epod_document',
      resource_id: saved.id,
      metadata: { delivery_id: deliveryId, document_code: saved.document_code },
    });

    return saved;
  }

  // ------------------------------------------------------------------
  // Performance
  // ------------------------------------------------------------------

  async getPerformance(orgId: string) {
    const deliveries = await this.deliveryRepo.find({ where: { organization_id: orgId } });
    return computeDeliveryPerformance(
      deliveries.map((d) => ({
        status: d.status as EpodStatus,
        scheduled_at: d.scheduled_at,
        delivered_at: d.delivered_at,
        exception_type: (d.exception_types ?? [])[0] ?? null,
      })),
    );
  }

  async getSummary(orgId: string) {
    const deliveries = await this.deliveryRepo.find({ where: { organization_id: orgId } });
    const photos = await this.photoRepo.find({ where: { organization_id: orgId } });
    const exceptions = await this.exceptionRepo.find({ where: { organization_id: orgId } });
    const documents = await this.documentRepo.find({ where: { organization_id: orgId } });

    return summarizeDeliveries(
      deliveries.map((d) => ({
        status: d.status as EpodStatus,
        exception_type: (d.exception_types ?? [])[0] ?? null,
      })),
    );
  }

  // ------------------------------------------------------------------
  // Private helpers
  // ------------------------------------------------------------------

  private async dispatchWebhook(orgId: string, event: string, payload: any): Promise<void> {
    // Degraded gracefully when WebhooksService is not injected.
  }
}
