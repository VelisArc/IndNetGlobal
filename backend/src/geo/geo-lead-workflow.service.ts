import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { GeoLead, GeoLeadEvent, GeoListing } from './entities';

export const GEO_LEAD_STATUSES = ['new', 'contacted', 'follow_up', 'closed'] as const;
type LeadStatus = (typeof GEO_LEAD_STATUSES)[number];
const TRANSITIONS: Record<LeadStatus, readonly LeadStatus[]> = {
  new: ['contacted', 'follow_up', 'closed'],
  contacted: ['follow_up', 'closed'],
  follow_up: ['contacted', 'closed'],
  closed: ['new'],
};

/** Workspace-scoped enquiry management. Public submissions never expose this history. */
@Injectable()
export class GeoLeadWorkflowService {
  constructor(private readonly db: DataSource) {}

  private async scopedLead(manager: EntityManager, org: string, id: string, lock = false) {
    if (!org) throw new BadRequestException('Workspace required');
    const lead = await manager.getRepository(GeoLead).findOne({
      where: { id },
      ...(lock && manager.connection.options.type === 'postgres'
        ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });
    if (!lead) throw new NotFoundException('Enquiry not found');
    const listing = await manager.getRepository(GeoListing).findOne({
      where: { id: lead.geo_listing_id, organization_id: org },
      select: ['id', 'title'],
    });
    if (!listing) throw new NotFoundException('Enquiry not found');
    return { lead, listing };
  }

  async inbox(org: string, actorId: string, filters: {
    status?: string; mine?: boolean; due?: boolean; page?: number; limit?: number;
  }) {
    if (!org) throw new BadRequestException('Workspace required');
    if (filters.status && !GEO_LEAD_STATUSES.includes(filters.status as LeadStatus)) {
      throw new BadRequestException('Invalid enquiry status');
    }
    const page = Math.min(Math.max(Math.trunc(filters.page || 1), 1), 100000);
    const limit = Math.min(Math.max(Math.trunc(filters.limit || 25), 1), 100);
    const qb = this.db.getRepository(GeoLead).createQueryBuilder('lead')
      .innerJoin(GeoListing, 'listing', 'CAST(listing.id AS TEXT) = lead.geo_listing_id')
      .addSelect('listing.title', 'listing_title')
      .where('listing.organization_id = :org', { org });
    if (filters.status) qb.andWhere('lead.status = :status', { status: filters.status });
    if (filters.mine) qb.andWhere('lead.assigned_to = :actorId', { actorId });
    if (filters.due) qb.andWhere('lead.status = :follow AND lead.follow_up_at <= :now', {
      follow: 'follow_up', now: new Date(),
    });
    const total = await qb.getCount();
    const { entities, raw } = await qb.orderBy('lead.created_at', 'DESC')
      .addOrderBy('lead.id', 'DESC').skip((page - 1) * limit).take(limit)
      .getRawAndEntities();
    return { items: entities.map((lead, i) => ({ lead, listing_title: raw[i].listing_title })),
      total, page, limit, pages: Math.ceil(total / limit) };
  }

  async detail(org: string, id: string) {
    const result = await this.scopedLead(this.db.manager, org, id);
    const events = await this.db.getRepository(GeoLeadEvent).find({
      where: { lead_id: id }, order: { created_at: 'DESC', id: 'DESC' }, take: 100,
    });
    return { ...result, events };
  }

  async update(org: string, actorId: string, id: string, input: {
    version: number; status: LeadStatus; follow_up_at?: string | null; note?: string;
  }) {
    if (!input || !Number.isInteger(input.version) || input.version < 1 ||
        !GEO_LEAD_STATUSES.includes(input.status)) {
      throw new BadRequestException('A valid version and status are required');
    }
    if (input.note != null && (typeof input.note !== 'string' || input.note.length > 4000)) {
      throw new BadRequestException('Note must be at most 4000 characters');
    }
    let due: Date | null = null;
    if (input.status === 'follow_up') {
      if (typeof input.follow_up_at !== 'string' ||
          !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(input.follow_up_at)) {
        throw new BadRequestException('A follow-up timestamp with timezone is required');
      }
      due = new Date(input.follow_up_at);
      if (!Number.isFinite(due.getTime())) throw new BadRequestException('Invalid follow-up time');
    }
    return this.db.transaction(async (manager) => {
      const { lead } = await this.scopedLead(manager, org, id, true);
      if (lead.workflow_version !== input.version) {
        throw new ConflictException('Enquiry changed. Reload before saving.');
      }
      if (lead.status !== input.status &&
          !(TRANSITIONS[lead.status as LeadStatus] || []).includes(input.status)) {
        throw new ConflictException('This enquiry status transition is not allowed');
      }
      const previous = { status: lead.status, follow_up_at: lead.follow_up_at || null };
      lead.status = input.status;
      lead.follow_up_at = due;
      lead.workflow_version += 1;
      const saved = await manager.getRepository(GeoLead).save(lead);
      const events = manager.getRepository(GeoLeadEvent);
      await events.save(events.create({
        lead_id: id, actor_id: actorId, kind: 'workflow_updated',
        note: input.note?.trim() || null,
        changes: { previous, current: { status: saved.status, follow_up_at: due } },
      }));
      return saved;
    });
  }
}
