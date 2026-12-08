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
import { ProductPassport } from './entities/product-passport.entity';
import { PassportLifecycleEvent } from './entities/passport-lifecycle-event.entity';
import { PASSPORT_STATUS, PRODUCT_CATEGORY } from './entities/product-passport.entity';
import { PASSPORT_EVENT_TYPE } from './entities/passport-lifecycle-event.entity';
import {
  requireFields,
  requireEnum,
  requireNumber,
  requireString,
  optionalDate,
  parsePagination,
} from '../utils/validation.util';

const round2 = (n: number): number => Math.round(n * 100) / 100;

@Injectable()
export class DigitalProductPassportService {
  private readonly logger = new Logger(DigitalProductPassportService.name);

  constructor(
    @InjectRepository(ProductPassport)
    private readonly passportRepo: Repository<ProductPassport>,
    @InjectRepository(PassportLifecycleEvent)
    private readonly eventRepo: Repository<PassportLifecycleEvent>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  async listPassports(orgId: string, filters: {
    status?: string;
    category?: string;
    page: number;
    limit: number;
  }) {
    const qb = this.passportRepo
      .createQueryBuilder('p')
      .where('p.organization_id = :orgId', { orgId });
    if (filters.status) {
      qb.andWhere('p.status = :status', { status: filters.status });
    }
    if (filters.category) {
      qb.andWhere('p.product_category = :category', { category: filters.category });
    }
    const [passports, total] = await qb
      .orderBy('p.created_at', 'DESC')
      .skip((filters.page - 1) * filters.limit)
      .take(filters.limit)
      .getManyAndCount();
    return {
      passports,
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.max(Math.ceil(total / filters.limit), 1),
    };
  }

  async createPassport(actor: any, body: {
    passport_number: string;
    product_name: string;
    product_category?: string;
    gtin?: string | null;
    model_number?: string | null;
    serial_number?: string | null;
    manufacturer_name?: string | null;
    facility_location?: string | null;
    country_of_origin?: string | null;
    compliance_frameworks?: string[];
    recycled_content_pct?: number;
    carbon_footprint_kgco2e?: number;
    durability_score?: number;
    repairability_score?: number;
    recyclability_score?: number;
    valid_until?: string | null;
  }) {
    const orgId = actor.organization_id;
    requireFields(body, ['passport_number', 'product_name']);
    const passportNumber = requireString(body.passport_number, 'passport_number', {
      min: 4, max: 64,
    });
    const productName = requireString(body.product_name, 'product_name', { min: 2, max: 255 });

    const productCategory = requireEnum(
      body.product_category || 'other',
      'product_category',
      PRODUCT_CATEGORY,
    );

    const existing = await this.passportRepo.findOne({
      where: { organization_id: orgId, passport_number: passportNumber },
    });
    if (existing) {
      throw new BadRequestException('A passport with this number already exists');
    }

    const recycledPct = requireNumber(body.recycled_content_pct, 'recycled_content_pct', {
      min: 0, max: 100,
    });
    const carbonFootprint = requireNumber(body.carbon_footprint_kgco2e, 'carbon_footprint_kgco2e', {
      min: 0,
    });
    const durability = requireNumber(body.durability_score, 'durability_score', {
      min: 0, max: 100,
    });
    const repairability = requireNumber(body.repairability_score, 'repairability_score', {
      min: 0, max: 100,
    });
    const recyclability = requireNumber(body.recyclability_score, 'recyclability_score', {
      min: 0, max: 100,
    });

    const validUntil = optionalDate(body.valid_until, 'valid_until');

    const saved = await this.passportRepo.save(this.passportRepo.create({
      organization_id: orgId,
      passport_number: passportNumber,
      product_name: productName,
      product_category: productCategory,
      gtin: requireString(body.gtin, 'gtin', { max: 64 }) || null,
      model_number: requireString(body.model_number, 'model_number', { max: 128 }) || null,
      serial_number: requireString(body.serial_number, 'serial_number', { max: 128 }) || null,
      manufacturer_name: requireString(body.manufacturer_name, 'manufacturer_name', { max: 255 }) || null,
      facility_location: requireString(body.facility_location, 'facility_location', { max: 255 }) || null,
      country_of_origin: requireString(body.country_of_origin, 'country_of_origin', { max: 2 }) || null,
      compliance_frameworks: Array.isArray(body.compliance_frameworks) ? body.compliance_frameworks : [],
      recycled_content_pct: recycledPct ?? 0,
      carbon_footprint_kgco2e: carbonFootprint ?? 0,
      durability_score: durability ?? 0,
      repairability_score: repairability ?? 0,
      recyclability_score: recyclability ?? 0,
      substances_of_concern: [],
      data_carrier: 'qr',
      passport_url: null,
      technical_documentation: {},
      valid_until: validUntil ? validUntil.toISOString() : null,
      lifecycle_event_count: 0,
      created_by: actor.id || null,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'product.passport_create',
      resource_type: 'product_passport',
      resource_id: saved.id,
      metadata: { passport_number: saved.passport_number, product_name: saved.product_name },
    });

    await this.webhooks?.dispatchEvent(orgId, 'product.passport_created', {
      passport_id: saved.id,
      passport_number: saved.passport_number,
      product_name: saved.product_name,
      product_category: saved.product_category,
    });

    return saved;
  }

  async getPassport(orgId: string, id: string) {
    const passport = await this.passportRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!passport) throw new NotFoundException('Passport not found');

    const events = await this.eventRepo.find({
      where: { organization_id: orgId, passport_id: id },
      order: { occurred_at: 'DESC', created_at: 'DESC' },
    });

    return { passport, events };
  }

  async updatePassport(actor: any, orgId: string, id: string, body: any) {
    const passport = await this.passportRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!passport) throw new NotFoundException('Passport not found');

    const updated = await this.passportRepo.save(this.passportRepo.merge(passport, {
      product_name: requireString(body.product_name, 'product_name', { min: 2, max: 255 }) ?? passport.product_name,
      product_category: body.product_category !== undefined
        ? requireEnum(body.product_category, 'product_category', PRODUCT_CATEGORY)
        : passport.product_category,
      gtin: requireString(body.gtin, 'gtin', { max: 64 }) ?? null,
      model_number: requireString(body.model_number, 'model_number', { max: 128 }) ?? null,
      serial_number: requireString(body.serial_number, 'serial_number', { max: 128 }) ?? null,
      manufacturer_name: requireString(body.manufacturer_name, 'manufacturer_name', { max: 255 }) ?? null,
      facility_location: requireString(body.facility_location, 'facility_location', { max: 255 }) ?? null,
      country_of_origin: requireString(body.country_of_origin, 'country_of_origin', { max: 2 }) ?? null,
      compliance_frameworks: Array.isArray(body.compliance_frameworks) ? body.compliance_frameworks : passport.compliance_frameworks,
      recycled_content_pct: requireNumber(body.recycled_content_pct, 'recycled_content_pct', { min: 0, max: 100 }) ?? passport.recycled_content_pct,
      carbon_footprint_kgco2e: requireNumber(body.carbon_footprint_kgco2e, 'carbon_footprint_kgco2e', { min: 0 }) ?? passport.carbon_footprint_kgco2e,
      durability_score: requireNumber(body.durability_score, 'durability_score', { min: 0, max: 100 }) ?? passport.durability_score,
      repairability_score: requireNumber(body.repairability_score, 'repairability_score', { min: 0, max: 100 }) ?? passport.repairability_score,
      recyclability_score: requireNumber(body.recyclability_score, 'recyclability_score', { min: 0, max: 100 }) ?? passport.recyclability_score,
      substances_of_concern: Array.isArray(body.substances_of_concern) ? body.substances_of_concern : passport.substances_of_concern,
      data_carrier: body.data_carrier !== undefined ? body.data_carrier : passport.data_carrier,
      passport_url: requireString(body.passport_url, 'passport_url', { max: 2048 }) ?? null,
      technical_documentation: body.technical_documentation ?? passport.technical_documentation,
      valid_until: body.valid_until !== undefined ? (optionalDate(body.valid_until, 'valid_until')?.toISOString() || null) : passport.valid_until,
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'product.passport_update',
      resource_type: 'product_passport',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'product.passport_updated', {
      passport_id: id,
      passport_number: updated.passport_number,
    });

    return updated;
  }

  async activatePassport(actor: any, orgId: string, id: string) {
    const passport = await this.passportRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!passport) throw new NotFoundException('Passport not found');

    const updated = await this.passportRepo.save(this.passportRepo.merge(passport, {
      status: 'active',
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'product.passport_activate',
      resource_type: 'product_passport',
      resource_id: id,
    });

    await this.webhooks?.dispatchEvent(orgId, 'product.passport_activated', {
      passport_id: id,
    });

    return updated;
  }

  async archivePassport(actor: any, orgId: string, id: string) {
    const passport = await this.passportRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!passport) throw new NotFoundException('Passport not found');

    const updated = await this.passportRepo.save(this.passportRepo.merge(passport, {
      status: 'archived',
    }));

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'product.passport_archive',
      resource_type: 'product_passport',
      resource_id: id,
    });

    return updated;
  }

  async addLifecycleEvent(actor: any, orgId: string, passportId: string, body: {
    event_type: string;
    description?: string | null;
    location?: string | null;
    actor_name?: string | null;
    occurred_at?: string | null;
    event_data?: Record<string, unknown>;
  }) {
    const passport = await this.passportRepo.findOne({
      where: { organization_id: orgId, id: passportId },
    });
    if (!passport) throw new NotFoundException('Passport not found');

    const eventType = requireEnum(body.event_type, 'event_type', PASSPORT_EVENT_TYPE as any);
    const occurredAt = optionalDate(body.occurred_at, 'occurred_at');

    const saved = await this.eventRepo.save(this.eventRepo.create({
      organization_id: orgId,
      passport_id: passportId,
      event_type: eventType,
      description: requireString(body.description, 'description', { max: 2000 }) || null,
      location: requireString(body.location, 'location', { max: 255 }) || null,
      actor_name: requireString(body.actor_name, 'actor_name', { max: 255 }) || null,
      occurred_at: occurredAt || new Date(),
      event_data: body.event_data || {},
    } as PassportLifecycleEvent));

    await this.passportRepo.increment({ id: passportId, organization_id: orgId }, 'lifecycle_event_count', 1);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'product.passport_event_add',
      resource_type: 'product_passport',
      resource_id: passportId,
      metadata: { event_type: eventType, event_id: saved.id },
    });

    await this.webhooks?.dispatchEvent(orgId, 'product.passport_event_added', {
      passport_id: passportId,
      event_id: saved.id,
      event_type: eventType,
    });

    return saved;
  }

  async getSummary(orgId: string) {
    const total = await this.passportRepo.count({ where: { organization_id: orgId } });
    const active = await this.passportRepo.count({
      where: { organization_id: orgId, status: 'active' },
    });
    const drafts = await this.passportRepo.count({
      where: { organization_id: orgId, status: 'draft' },
    });

    const categories = await this.passportRepo
      .createQueryBuilder('p')
      .select('p.product_category', 'category')
      .addSelect('COUNT(*)', 'count')
      .where('p.organization_id = :orgId', { orgId })
      .groupBy('p.product_category')
      .getRawMany();

    return { total, active, drafts, categories };
  }

  async generateDPPUrl(orgId: string, id: string) {
    const passport = await this.passportRepo.findOne({
      where: { organization_id: orgId, id },
    });
    if (!passport) throw new NotFoundException('Passport not found');

    const base = process.env.DPP_BASE_URL || 'https://passports.indnetglobal.com';
    const url = `${base}/passports/${id}`;
    const updated = await this.passportRepo.save(this.passportRepo.merge(passport, {
      passport_url: url,
    }));

    return { passport_id: id, passport_url: updated.passport_url };
  }
}
