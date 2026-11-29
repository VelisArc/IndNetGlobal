import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuditService } from '../audit/audit.service';
import { Inquiry } from '../subscription/entities/subscription.entity';
import {
  optionalDate,
  optionalUuid,
  parsePagination,
  pickDefined,
  requireEnum,
  requireFields,
  requireNumber,
  requireString,
  requireUuid,
  validateEmail,
} from '../utils/validation.util';
import { WebhooksService } from '../webhooks/webhooks.service';
import {
  CRM_CONTACT_SOURCES,
  CRM_CONTACT_TYPES,
  CRM_LIFECYCLES,
  CrmContact,
  type CrmContactSource,
  type CrmContactType,
  type CrmLifecycle,
} from './entities/crm-contact.entity';
import {
  CRM_ACTIVITY_STATUSES,
  CRM_ACTIVITY_TYPES,
  CrmActivity,
  TASK_DEFAULT_DUE_DAYS,
  type CrmActivityStatus,
  type CrmActivityType,
} from './entities/crm-activity.entity';
import {
  CRM_DEAL_STAGES,
  CrmDeal,
  isOpenDealStage,
  STAGE_PROBABILITY,
  assertDealStageTransition,
  type CrmDealStage,
} from './entities/crm-deal.entity';

const round2 = (n: number): number => Math.round(n * 100) / 100;

const DAY_MS = 86_400_000;

/** Synthetic actor used by the automation engine for engine-created records. */
const ENGINE_ACTOR_ID = '00000000-0000-4000-8000-000000000001';

interface Actor {
  id: string;
  organization_id: string;
}

interface ContactFilters {
  q?: string;
  lifecycle?: string;
  source?: string;
  owner?: string;
  page?: number;
  limit?: number;
}

interface DealFilters {
  stage?: string;
  q?: string;
  contact_id?: string;
  page?: number;
  limit?: number;
}

interface ActivityFilters {
  contact_id?: string;
  deal_id?: string;
  status?: string;
  type?: string;
  limit?: number;
}

/**
 * CRM & Sales Pipeline: contacts, staged deals (stage board + weighted
 * forecast) and the follow-up activity ledger that keeps both honest.
 */
@Injectable()
export class CrmService {
  constructor(
    @InjectRepository(CrmContact)
    private readonly contactRepo: Repository<CrmContact>,
    @InjectRepository(CrmDeal)
    private readonly dealRepo: Repository<CrmDeal>,
    @InjectRepository(CrmActivity)
    private readonly activityRepo: Repository<CrmActivity>,
    @InjectRepository(Inquiry)
    private readonly inquiryRepo: Repository<Inquiry>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
    @Optional() private readonly webhooks?: WebhooksService,
  ) {}

  // ------------------------------------------------------------- read models

  async getSummary(orgId: string) {
    const [deals, contacts, activities] = await Promise.all([
      this.dealRepo.find({ where: { organization_id: orgId } }),
      this.contactRepo.find({ where: { organization_id: orgId } }),
      this.activityRepo.find({ where: { organization_id: orgId } }),
    ]);

    const now = Date.now();
    const openDeals = deals.filter((d) => isOpenDealStage(d.stage));
    const wonDeals = deals.filter((d) => d.stage === 'won');
    const lostDeals = deals.filter((d) => d.stage === 'lost');
    const decided = wonDeals.length + lostDeals.length;

    const stageFunnel = CRM_DEAL_STAGES.map((stage) => {
      const rows = deals.filter((d) => d.stage === stage);
      return {
        stage,
        count: rows.length,
        value: round2(rows.reduce((sum, d) => sum + Number(d.amount || 0), 0)),
      };
    });

    const quarterStart = this.quarterStart(new Date(now)).getTime();
    const wonThisQuarter = wonDeals.filter(
      (d) => (this.dealClosedAt(d)?.getTime() ?? 0) >= quarterStart,
    );
    const lostThisQuarter = lostDeals.filter(
      (d) => (this.dealClosedAt(d)?.getTime() ?? 0) >= quarterStart,
    );

    const openActivities = activities.filter(
      (a) => a.status === 'open' && a.due_at,
    );
    const overdue = openActivities.filter(
      (a) => new Date(a.due_at as Date).getTime() < now,
    );
    const dueIn7d = openActivities.filter((a) => {
      const due = new Date(a.due_at as Date).getTime();
      return due >= now && due <= now + 7 * DAY_MS;
    });
    const newLeads = contacts.filter(
      (c) =>
        c.lifecycle === 'lead' &&
        new Date(c.created_at).getTime() >= now - 30 * DAY_MS,
    );

    return {
      stage_funnel: stageFunnel,
      open_pipeline_value: round2(
        openDeals.reduce((sum, d) => sum + Number(d.amount || 0), 0),
      ),
      weighted_forecast: round2(
        openDeals.reduce(
          (sum, d) =>
            sum + (Number(d.amount || 0) * Number(d.probability || 0)) / 100,
          0,
        ),
      ),
      win_rate_pct: decided ? round2((wonDeals.length / decided) * 100) : 0,
      won_this_quarter: {
        count: wonThisQuarter.length,
        value: round2(
          wonThisQuarter.reduce((sum, d) => sum + Number(d.amount || 0), 0),
        ),
      },
      lost_this_quarter: lostThisQuarter.length,
      open_deals: openDeals.length,
      contacts_total: contacts.length,
      activities_overdue: overdue.filter((a) => a.type === 'task').length,
      activities_due_7d: dueIn7d.length,
      new_leads_30d: newLeads.length,
    };
  }

  async listContacts(orgId: string, filters: ContactFilters = {}) {
    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );

    const qb = this.contactRepo
      .createQueryBuilder('c')
      .where('c.organization_id = :orgId', { orgId });

    if (filters.lifecycle) {
      qb.andWhere('c.lifecycle = :lifecycle', {
        lifecycle: requireEnum(filters.lifecycle, 'lifecycle', CRM_LIFECYCLES),
      });
    }
    if (filters.source) {
      qb.andWhere('c.source = :source', {
        source: requireEnum(filters.source, 'source', CRM_CONTACT_SOURCES),
      });
    }
    if (filters.owner) {
      optionalUuid(filters.owner, 'owner');
      qb.andWhere('c.owner_user_id = :owner', { owner: filters.owner });
    }
    if (filters.q) {
      const pattern = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        `(LOWER(c.name) LIKE :pattern
          OR LOWER(c.company_name) LIKE :pattern
          OR LOWER(COALESCE(c.email, '')) LIKE :pattern
          OR LOWER(COALESCE(c.phone, '')) LIKE :pattern)`,
        { pattern },
      );
    }

    const [items, total] = await qb
      .orderBy('c.created_at', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      total_pages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async getContact(orgId: string, id: string) {
    const contact = await this.contactRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contact) throw new NotFoundException('CRM contact not found');

    const [deals, activities] = await Promise.all([
      this.dealRepo.find({
        where: { organization_id: orgId, contact_id: id },
        order: { created_at: 'DESC' },
      }),
      this.activityRepo.find({
        where: { organization_id: orgId, contact_id: id },
        order: { created_at: 'DESC' },
        take: 20,
      }),
    ]);

    return { contact, deals, activities };
  }

  async createContact(actor: Actor, body: any): Promise<CrmContact> {
    const orgId = actor.organization_id;
    requireFields(body, ['name']);
    const name = requireString(body.name, 'name', { min: 2, max: 240 })!;
    const contactType: CrmContactType =
      body.contact_type && CRM_CONTACT_TYPES.includes(body.contact_type)
        ? body.contact_type
        : 'person';
    const source: CrmContactSource =
      body.source && CRM_CONTACT_SOURCES.includes(body.source)
        ? body.source
        : 'manual';
    const lifecycle: CrmLifecycle =
      body.lifecycle && CRM_LIFECYCLES.includes(body.lifecycle)
        ? body.lifecycle
        : 'lead';

    const email = this.normalizeEmail(body.email);
    const phone = requireString(body.phone, 'phone', { max: 40 });
    const tags = this.normalizeTags(body.tags);

    if (body.owner_user_id) optionalUuid(body.owner_user_id, 'owner_user_id');
    if (body.linked_organization_id) {
      optionalUuid(body.linked_organization_id, 'linked_organization_id');
    }
    if (body.source_inquiry_id) {
      optionalUuid(body.source_inquiry_id, 'source_inquiry_id');
    }

    const saved = await this.contactRepo.save(
      this.contactRepo.create({
        organization_id: orgId,
        contact_type: contactType,
        name,
        company_name: requireString(body.company_name, 'company_name', {
          max: 240,
        }),
        designation: requireString(body.designation, 'designation', {
          max: 160,
        }),
        email: email || null,
        phone: phone || null,
        source,
        lifecycle,
        tags,
        owner_user_id: body.owner_user_id || null,
        linked_organization_id: body.linked_organization_id || null,
        source_inquiry_id: body.source_inquiry_id || null,
        notes: requireString(body.notes, 'notes', { max: 5000 }),
        next_follow_up_at:
          optionalDate(body.next_follow_up_at, 'next_follow_up_at') || null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.contact_create',
      resource_type: 'crm_contact',
      resource_id: saved.id,
      metadata: {
        name: saved.name,
        source: saved.source,
        lifecycle: saved.lifecycle,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'crm.contact_created', {
      contact_id: saved.id,
      name: saved.name,
      source: saved.source,
      lifecycle: saved.lifecycle,
      owner_user_id: saved.owner_user_id,
    });

    return saved;
  }

  async updateContact(actor: Actor, id: string, body: any): Promise<CrmContact> {
    const orgId = actor.organization_id;
    const contact = await this.contactRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contact) throw new NotFoundException('CRM contact not found');

    const patch = pickDefined<CrmContact>(body, [
      'name',
      'company_name',
      'designation',
      'email',
      'phone',
      'contact_type',
      'source',
      'lifecycle',
      'tags',
      'owner_user_id',
      'linked_organization_id',
      'source_inquiry_id',
      'notes',
      'next_follow_up_at',
    ]);

    if (patch.name !== undefined) {
      patch.name = requireString(patch.name, 'name', { min: 2, max: 240 })!;
    }
    if (patch.company_name !== undefined) {
      patch.company_name =
        requireString(patch.company_name, 'company_name', { max: 240 }) || '';
    }
    if (patch.designation !== undefined) {
      patch.designation =
        requireString(patch.designation, 'designation', { max: 160 }) || '';
    }
    if (patch.email !== undefined) {
      patch.email = this.normalizeEmail(patch.email) || null;
    }
    if (patch.phone !== undefined) {
      patch.phone = requireString(patch.phone, 'phone', { max: 40 }) || null;
    }
    if (patch.contact_type !== undefined) {
      patch.contact_type = requireEnum(
        patch.contact_type,
        'contact_type',
        CRM_CONTACT_TYPES,
      );
    }
    if (patch.source !== undefined) {
      patch.source = requireEnum(patch.source, 'source', CRM_CONTACT_SOURCES);
    }
    if (patch.notes !== undefined) {
      patch.notes = requireString(patch.notes, 'notes', { max: 5000 }) || '';
    }
    if (patch.owner_user_id !== undefined) {
      optionalUuid(patch.owner_user_id, 'owner_user_id');
      patch.owner_user_id = patch.owner_user_id || null;
    }
    if (patch.linked_organization_id !== undefined) {
      optionalUuid(patch.linked_organization_id, 'linked_organization_id');
      patch.linked_organization_id = patch.linked_organization_id || null;
    }
    if (patch.source_inquiry_id !== undefined) {
      optionalUuid(patch.source_inquiry_id, 'source_inquiry_id');
      patch.source_inquiry_id = patch.source_inquiry_id || null;
    }
    if (patch.next_follow_up_at !== undefined) {
      patch.next_follow_up_at =
        optionalDate(patch.next_follow_up_at, 'next_follow_up_at') || null;
    }
    if (patch.tags !== undefined) {
      patch.tags = this.normalizeTags(patch.tags);
    }
    if (patch.lifecycle !== undefined) {
      patch.lifecycle = requireEnum(
        patch.lifecycle,
        'lifecycle',
        CRM_LIFECYCLES,
      );
    }

    const previousLifecycle = contact.lifecycle;
    const saved = await this.contactRepo.save(
      this.contactRepo.create({ ...contact, ...patch }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.contact_update',
      resource_type: 'crm_contact',
      resource_id: saved.id,
      metadata: { fields: Object.keys(patch) },
    });
    if (patch.lifecycle !== undefined && patch.lifecycle !== previousLifecycle) {
      await this.auditService.log({
        organization_id: orgId,
        actor_user_id: actor.id,
        action: 'crm.contact_lifecycle_changed',
        resource_type: 'crm_contact',
        resource_id: saved.id,
        metadata: { from: previousLifecycle, to: saved.lifecycle },
      });
    }

    return saved;
  }

  async deleteContact(actor: Actor, id: string): Promise<{ id: string }> {
    const orgId = actor.organization_id;
    const contact = await this.contactRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!contact) throw new NotFoundException('CRM contact not found');
    await this.contactRepo.remove(contact);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.contact_delete',
      resource_type: 'crm_contact',
      resource_id: id,
      metadata: { name: contact.name },
    });
    return { id };
  }

  /**
   * Capture an inbound marketplace inquiry as a CRM contact. An inquiry that
   * was already captured is refused, so the pipeline never receives the same
   * lead twice.
   */
  async createContactFromInquiry(
    actor: Actor,
    inquiryId: string,
  ): Promise<CrmContact> {
    const orgId = actor.organization_id;
    requireUuid(inquiryId, 'inquiry_id');

    const inquiry = await this.inquiryRepo.findOne({
      where: { id: inquiryId },
    });
    if (!inquiry) throw new NotFoundException('Inquiry not found');
    if (inquiry.buyer_org_id !== orgId && inquiry.supplier_org_id !== orgId) {
      throw new NotFoundException('Inquiry not found for this organization');
    }

    const alreadyCaptured = await this.contactRepo.findOne({
      where: { organization_id: orgId, source_inquiry_id: inquiryId },
    });
    if (alreadyCaptured) {
      throw new ConflictException(
        'This inquiry was already captured as a CRM contact',
      );
    }

    const meta = (inquiry.metadata || {}) as Record<string, any>;
    const companyName = String(meta.company_name || '').trim();
    const contactName = String(meta.contact_name || '').trim();
    const email = this.normalizeEmail(meta.email || meta.contact_email);
    const phone = requireString(meta.phone || meta.contact_phone, 'phone', {
      max: 40,
    });
    const name = (
      companyName ||
      contactName ||
      email ||
      inquiry.subject ||
      'Unknown contact'
    ).slice(0, 240);

    const quantityLabel = inquiry.quantity
      ? ` · ${inquiry.quantity}${inquiry.unit ? ` ${inquiry.unit}` : ''}`
      : '';
    const notes = [
      `Captured from inquiry ${inquiry.id}`,
      `Subject: ${inquiry.subject}`,
      inquiry.product_name
        ? `Product: ${inquiry.product_name}${quantityLabel}`
        : null,
      `Inquiry status: ${inquiry.status}`,
      inquiry.message ? `Message: ${String(inquiry.message).slice(0, 400)}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    const linkedOrganizationId =
      inquiry.buyer_org_id === orgId
        ? inquiry.supplier_org_id
        : inquiry.buyer_org_id;

    const contact = await this.dataSource.transaction(async (manager) => {
      const contacts = manager.getRepository(CrmContact);
      const activities = manager.getRepository(CrmActivity);

      const savedContact = await contacts.save(
        contacts.create({
          organization_id: orgId,
          contact_type: companyName ? 'company' : 'person',
          name,
          company_name: companyName,
          designation: String(meta.designation || '').trim().slice(0, 160),
          email: email || null,
          phone: phone || null,
          source: 'inquiry',
          lifecycle: 'lead',
          tags: [],
          linked_organization_id: linkedOrganizationId || null,
          source_inquiry_id: inquiry.id,
          notes,
          created_by: actor.id || null,
        }),
      );

      await activities.save(
        activities.create({
          organization_id: orgId,
          contact_id: savedContact.id,
          deal_id: null,
          type: 'note',
          subject: `Captured from inquiry ${inquiry.id}`,
          body: notes,
          status: 'open',
          created_by: actor.id || null,
        }),
      );

      return savedContact;
    });

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.contact_from_inquiry',
      resource_type: 'crm_contact',
      resource_id: contact.id,
      metadata: {
        inquiry_id: inquiry.id,
        subject: inquiry.subject,
        linked_organization_id: contact.linked_organization_id,
      },
    });
    await this.webhooks?.dispatchEvent(orgId, 'crm.contact_created', {
      contact_id: contact.id,
      name: contact.name,
      source: 'inquiry',
      lifecycle: contact.lifecycle,
      inquiry_id: inquiry.id,
    });

    return contact;
  }

  // ------------------------------------------------------------------ deals

  async listDeals(orgId: string, filters: DealFilters = {}) {
    const { page, limit, skip, take } = parsePagination(
      { page: filters.page, limit: filters.limit },
      { defaultLimit: 20, maxLimit: 100 },
    );

    const qb = this.dealRepo
      .createQueryBuilder('d')
      .where('d.organization_id = :orgId', { orgId });

    if (filters.stage) {
      qb.andWhere('d.stage = :stage', {
        stage: requireEnum(filters.stage, 'stage', CRM_DEAL_STAGES),
      });
    }
    if (filters.contact_id) {
      optionalUuid(filters.contact_id, 'contact_id');
      qb.andWhere('d.contact_id = :contactId', {
        contactId: filters.contact_id,
      });
    }
    if (filters.q) {
      const pattern = `%${filters.q.trim().toLowerCase()}%`;
      qb.andWhere(
        `(LOWER(d.deal_number) LIKE :pattern
          OR LOWER(d.title) LIKE :pattern
          OR LOWER(COALESCE(d.supplier_name, '')) LIKE :pattern)`,
        { pattern },
      );
    }

    // Board order first, newest first inside a stage.
    const stageOrder = CRM_DEAL_STAGES.map(
      (stage, index) => `WHEN '${stage}' THEN ${index}`,
    ).join(' ');

    const [items, total] = await qb
      .orderBy(
        `CASE d.stage ${stageOrder} ELSE ${CRM_DEAL_STAGES.length} END`,
        'ASC',
      )
      .addOrderBy('d.created_at', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      total_pages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async getDeal(orgId: string, id: string) {
    const deal = await this.dealRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!deal) throw new NotFoundException('CRM deal not found');

    const [contact, activities] = await Promise.all([
      this.contactRepo.findOne({
        where: { id: deal.contact_id, organization_id: orgId },
      }),
      this.activityRepo.find({
        where: { organization_id: orgId, deal_id: id },
        order: { created_at: 'DESC' },
        take: 20,
      }),
    ]);

    return { deal, contact: contact || null, activities };
  }

  async createDeal(actor: Actor, body: any): Promise<CrmDeal> {
    const orgId = actor.organization_id;
    requireFields(body, ['title', 'contact_id']);
    const title = requireString(body.title, 'title', { min: 2, max: 240 })!;
    requireUuid(body.contact_id, 'contact_id');

    const contact = await this.contactRepo.findOne({
      where: { id: body.contact_id, organization_id: orgId },
    });
    if (!contact) {
      throw new BadRequestException(
        'contact_id must reference a contact in your organization',
      );
    }

    const stage: CrmDealStage =
      body.stage && CRM_DEAL_STAGES.includes(body.stage)
        ? body.stage
        : 'lead';
    const amount = round2(
      requireNumber(body.amount ?? 0, 'amount', { min: 0 }) || 0,
    );
    const probability = this.resolveProbability(body.probability, stage);
    if (body.owner_user_id) optionalUuid(body.owner_user_id, 'owner_user_id');
    if (body.source_rfx_id) optionalUuid(body.source_rfx_id, 'source_rfx_id');

    const expectedCloseDate = optionalDate(
      body.expected_close_date,
      'expected_close_date',
    );
    const dealNumber = await this.generateDealNumber(orgId);

    const saved = await this.dealRepo.save(
      this.dealRepo.create({
        organization_id: orgId,
        deal_number: dealNumber,
        title,
        contact_id: contact.id,
        supplier_name:
          requireString(body.supplier_name, 'supplier_name', { max: 240 }) ||
          contact.company_name ||
          contact.name,
        stage,
        probability,
        amount,
        currency: String(body.currency || 'INR')
          .trim()
          .toUpperCase()
          .slice(0, 10),
        expected_close_date: expectedCloseDate
          ? expectedCloseDate.toISOString().slice(0, 10)
          : null,
        actual_close_date: null,
        lost_reason: null,
        source_rfx_id: body.source_rfx_id || null,
        owner_user_id: body.owner_user_id || null,
        notes: requireString(body.notes, 'notes', { max: 5000 }),
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.deal_create',
      resource_type: 'crm_deal',
      resource_id: saved.id,
      metadata: {
        deal_number: saved.deal_number,
        contact_id: contact.id,
        stage: saved.stage,
        amount: saved.amount,
      },
    });

    return saved;
  }

  async updateDeal(actor: Actor, id: string, body: any): Promise<CrmDeal> {
    const orgId = actor.organization_id;
    const deal = await this.dealRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!deal) throw new NotFoundException('CRM deal not found');

    const patch = pickDefined<CrmDeal>(body, [
      'title',
      'supplier_name',
      'amount',
      'currency',
      'probability',
      'expected_close_date',
      'actual_close_date',
      'lost_reason',
      'owner_user_id',
      'source_rfx_id',
      'notes',
    ]);

    if (patch.title !== undefined) {
      patch.title = requireString(patch.title, 'title', { min: 2, max: 240 })!;
    }
    if (patch.supplier_name !== undefined) {
      patch.supplier_name =
        requireString(patch.supplier_name, 'supplier_name', { max: 240 }) || '';
    }
    if (patch.amount !== undefined) {
      patch.amount = round2(
        requireNumber(patch.amount, 'amount', { min: 0 }) || 0,
      );
    }
    if (patch.currency !== undefined) {
      patch.currency =
        requireString(patch.currency, 'currency', { max: 10 }) || 'INR';
    }
    if (patch.probability !== undefined) {
      patch.probability = this.resolveProbability(patch.probability, deal.stage);
    }
    if (patch.expected_close_date !== undefined) {
      patch.expected_close_date = this.toDateOnly(
        optionalDate(patch.expected_close_date, 'expected_close_date'),
      );
    }
    if (patch.actual_close_date !== undefined) {
      patch.actual_close_date = this.toDateOnly(
        optionalDate(patch.actual_close_date, 'actual_close_date'),
      );
    }
    if (patch.lost_reason !== undefined) {
      patch.lost_reason =
        requireString(patch.lost_reason, 'lost_reason', { max: 300 }) || null;
    }
    if (patch.owner_user_id !== undefined) {
      optionalUuid(patch.owner_user_id, 'owner_user_id');
      patch.owner_user_id = patch.owner_user_id || null;
    }
    if (patch.source_rfx_id !== undefined) {
      optionalUuid(patch.source_rfx_id, 'source_rfx_id');
      patch.source_rfx_id = patch.source_rfx_id || null;
    }
    if (patch.notes !== undefined) {
      patch.notes = requireString(patch.notes, 'notes', { max: 5000 }) || '';
    }

    const saved = await this.dealRepo.save(
      this.dealRepo.create({ ...deal, ...patch }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.deal_update',
      resource_type: 'crm_deal',
      resource_id: saved.id,
      metadata: { deal_number: saved.deal_number, fields: Object.keys(patch) },
    });

    return saved;
  }

  async deleteDeal(actor: Actor, id: string): Promise<{ id: string }> {
    const orgId = actor.organization_id;
    const deal = await this.dealRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!deal) throw new NotFoundException('CRM deal not found');
    await this.dealRepo.remove(deal);
    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.deal_delete',
      resource_type: 'crm_deal',
      resource_id: id,
      metadata: { deal_number: deal.deal_number },
    });
    return { id };
  }

  async moveStage(
    actor: Actor,
    dealId: string,
    body: { stage?: string; lost_reason?: string; probability?: number } = {},
  ): Promise<CrmDeal> {
    const orgId = actor.organization_id;
    const deal = await this.dealRepo.findOne({
      where: { id: dealId, organization_id: orgId },
    });
    if (!deal) throw new NotFoundException('CRM deal not found');

    const nextStage = requireEnum(body.stage, 'stage', CRM_DEAL_STAGES);
    assertDealStageTransition(deal.stage, nextStage);

    if (nextStage === 'lost') {
      deal.lost_reason = requireString(body.lost_reason, 'lost_reason', {
        min: 2,
        max: 300,
        required: true,
      })!;
    } else {
      deal.lost_reason = null;
    }

    if (nextStage === 'won') {
      deal.actual_close_date = new Date().toISOString().slice(0, 10);
      deal.probability = 100;
    } else {
      deal.probability = this.resolveProbability(body.probability, nextStage);
    }

    const previousStage = deal.stage;
    deal.stage = nextStage;
    deal.version += 1;
    const saved = await this.dealRepo.save(deal);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.deal_stage_changed',
      resource_type: 'crm_deal',
      resource_id: saved.id,
      metadata: {
        deal_number: saved.deal_number,
        from: previousStage,
        to: nextStage,
        lost_reason: saved.lost_reason,
      },
    });

    await this.webhooks?.dispatchEvent(orgId, 'crm.deal_stage_changed', {
      deal_id: saved.id,
      deal_number: saved.deal_number,
      title: saved.title,
      contact_id: saved.contact_id,
      from: previousStage,
      to: nextStage,
      amount: Number(saved.amount),
      probability: saved.probability,
    });
    if (nextStage === 'won') {
      await this.webhooks?.dispatchEvent(orgId, 'crm.deal_won', {
        deal_id: saved.id,
        deal_number: saved.deal_number,
        title: saved.title,
        contact_id: saved.contact_id,
        amount: Number(saved.amount),
        actual_close_date: saved.actual_close_date,
      });
    }
    if (nextStage === 'lost') {
      await this.webhooks?.dispatchEvent(orgId, 'crm.deal_lost', {
        deal_id: saved.id,
        deal_number: saved.deal_number,
        title: saved.title,
        contact_id: saved.contact_id,
        amount: Number(saved.amount),
        lost_reason: saved.lost_reason,
      });
    }

    return saved;
  }

  // ------------------------------------------------------------- activities

  async createActivity(actor: Actor, body: any): Promise<CrmActivity> {
    const orgId = actor.organization_id;
    requireFields(body, ['subject']);
    const subject = requireString(body.subject, 'subject', {
      min: 2,
      max: 300,
    })!;
    const type: CrmActivityType =
      body.type && CRM_ACTIVITY_TYPES.includes(body.type) ? body.type : 'note';

    const contactId: string | null = body.contact_id ? body.contact_id : null;
    const dealId: string | null = body.deal_id ? body.deal_id : null;
    if (!contactId && !dealId) {
      throw new BadRequestException(
        'An activity must reference exactly one of contact_id or deal_id',
      );
    }
    if (contactId && dealId) {
      throw new BadRequestException(
        'An activity must reference exactly one of contact_id or deal_id, not both',
      );
    }
    if (contactId) {
      requireUuid(contactId, 'contact_id');
      const contact = await this.contactRepo.findOne({
        where: { id: contactId, organization_id: orgId },
      });
      if (!contact) {
        throw new BadRequestException(
          'contact_id must reference a contact in your organization',
        );
      }
    }
    if (dealId) {
      requireUuid(dealId, 'deal_id');
      const deal = await this.dealRepo.findOne({
        where: { id: dealId, organization_id: orgId },
      });
      if (!deal) {
        throw new BadRequestException(
          'deal_id must reference a deal in your organization',
        );
      }
    }

    const dueAt =
      optionalDate(body.due_at, 'due_at') ||
      (type === 'task'
        ? new Date(Date.now() + TASK_DEFAULT_DUE_DAYS * DAY_MS)
        : null);

    const saved = await this.activityRepo.save(
      this.activityRepo.create({
        organization_id: orgId,
        contact_id: contactId,
        deal_id: dealId,
        type,
        subject,
        body: requireString(body.body, 'body', { max: 5000 }),
        status: 'open',
        due_at: dueAt,
        completed_at: null,
        created_by: actor.id || null,
      }),
    );

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.activity_create',
      resource_type: 'crm_activity',
      resource_id: saved.id,
      metadata: {
        type: saved.type,
        contact_id: saved.contact_id,
        deal_id: saved.deal_id,
        due_at: saved.due_at,
      },
    });

    return saved;
  }

  async completeActivity(actor: Actor, id: string): Promise<CrmActivity> {
    const orgId = actor.organization_id;
    const activity = await this.activityRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!activity) throw new NotFoundException('CRM activity not found');
    if (activity.status === 'completed') {
      throw new ConflictException('Activity is already completed');
    }
    if (activity.status === 'cancelled') {
      throw new ConflictException('A cancelled activity cannot be completed');
    }
    activity.status = 'completed';
    activity.completed_at = new Date();
    const saved = await this.activityRepo.save(activity);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.activity_complete',
      resource_type: 'crm_activity',
      resource_id: saved.id,
      metadata: { subject: saved.subject },
    });

    return saved;
  }

  async cancelActivity(actor: Actor, id: string): Promise<CrmActivity> {
    const orgId = actor.organization_id;
    const activity = await this.activityRepo.findOne({
      where: { id, organization_id: orgId },
    });
    if (!activity) throw new NotFoundException('CRM activity not found');
    if (activity.status === 'cancelled') {
      throw new ConflictException('Activity is already cancelled');
    }
    if (activity.status === 'completed') {
      throw new ConflictException('A completed activity cannot be cancelled');
    }
    activity.status = 'cancelled';
    activity.completed_at = null;
    const saved = await this.activityRepo.save(activity);

    await this.auditService.log({
      organization_id: orgId,
      actor_user_id: actor.id,
      action: 'crm.activity_cancel',
      resource_type: 'crm_activity',
      resource_id: saved.id,
      metadata: { subject: saved.subject },
    });

    return saved;
  }

  async listActivities(orgId: string, filters: ActivityFilters = {}) {
    const take = Math.min(Math.max(Number(filters.limit) || 50, 1), 200);
    const where: Record<string, unknown> = { organization_id: orgId };
    if (filters.contact_id) {
      optionalUuid(filters.contact_id, 'contact_id');
      where.contact_id = filters.contact_id;
    }
    if (filters.deal_id) {
      optionalUuid(filters.deal_id, 'deal_id');
      where.deal_id = filters.deal_id;
    }
    if (filters.status) {
      where.status = requireEnum(
        filters.status,
        'status',
        CRM_ACTIVITY_STATUSES,
      );
    }
    if (filters.type) {
      where.type = requireEnum(filters.type, 'type', CRM_ACTIVITY_TYPES);
    }

    const items = await this.activityRepo.find({
      where,
      order: { created_at: 'DESC' },
      take,
    });

    return { items, total: items.length, limit: take };
  }

  // ----------------------------------------------------------------- helpers

  /**
   * Adapter for the workspace automation engine, which references CRM records
   * generically (`entity_type` / `entity_id`). Activities here are keyed by
   * contact or deal, so the generic reference is resolved onto those columns
   * and unknown entity types are refused instead of silently dropped.
   */
  async recordAutomationActivity(
    orgId: string,
    body: {
      entity_type?: string;
      entity_id?: string;
      subject?: string;
      body?: string;
      activity_type?: string;
      due_at?: string | Date | null;
    } = {},
  ): Promise<CrmActivity | null> {
    const entityType = String(body.entity_type || '').trim().toLowerCase();
    const entityId = String(body.entity_id || '').trim();
    if (!entityType || !entityId) return null;

    const activityBody: Record<string, unknown> = {
      subject: requireString(body.subject, 'subject', { min: 2, max: 300 })!,
      body: requireString(body.body, 'body', { max: 5000 }) || '',
      type:
        body.activity_type &&
        CRM_ACTIVITY_TYPES.includes(body.activity_type as any)
          ? body.activity_type
          : 'note',
      due_at: optionalDate(body.due_at, 'due_at') || null,
    };

    if (entityType === 'contact' || entityType === 'lead') {
      activityBody.contact_id = entityId;
    } else if (entityType === 'deal' || entityType === 'opportunity') {
      activityBody.deal_id = entityId;
    } else {
      return null;
    }

    return this.createActivity(
      { id: ENGINE_ACTOR_ID, organization_id: orgId },
      activityBody,
    );
  }

  private normalizeTags(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value
      .slice(0, 20)
      .map((tag: unknown) => String(tag).trim().slice(0, 40))
      .filter((tag: string) => tag.length > 0);
  }

  private normalizeEmail(value: unknown): string {
    const email = requireString(value, 'email', { max: 200 });
    if (!email) return '';
    if (!validateEmail(email)) {
      throw new BadRequestException('email must be a valid email address');
    }
    return email;
  }

  private resolveProbability(requested: unknown, stage: CrmDealStage): number {
    if (requested === undefined || requested === null || requested === '') {
      return STAGE_PROBABILITY[stage];
    }
    return Math.trunc(
      requireNumber(requested, 'probability', { min: 0, max: 100 })!,
    );
  }

  private toDateOnly(value: Date | undefined): string | null {
    return value ? value.toISOString().slice(0, 10) : null;
  }

  private quarterStart(now: Date): Date {
    const firstMonthOfQuarter = Math.floor(now.getMonth() / 3) * 3;
    return new Date(now.getFullYear(), firstMonthOfQuarter, 1, 0, 0, 0, 0);
  }

  /** Won/lost dates use `actual_close_date`; falls back to the last update. */
  private dealClosedAt(deal: CrmDeal): Date | null {
    if (deal.actual_close_date) {
      const parsed = new Date(`${deal.actual_close_date}T00:00:00`);
      if (Number.isFinite(parsed.getTime())) return parsed;
    }
    if (deal.updated_at) return new Date(deal.updated_at);
    return null;
  }

  /**
   * `CRM-YYYYMMDD-####` with a collision-avoiding retry. The unique index is
   * per organization, so a random suffix is fine as long as it is verified
   * before the insert.
   */
  private async generateDealNumber(orgId: string): Promise<string> {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const prefix = `CRM-${day}-`;
    for (let attempt = 0; attempt < 25; attempt += 1) {
      const candidate = `${prefix}${String(Math.floor(1000 + Math.random() * 9000))}`;
      const existing = await this.dealRepo.findOne({
        where: { organization_id: orgId, deal_number: candidate },
      });
      if (!existing) return candidate;
    }
    throw new ConflictException(
      'Could not allocate a unique deal number — retry the request',
    );
  }
}