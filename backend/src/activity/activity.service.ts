import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { ActivityEvent } from './entities/activity-event.entity';
import { Organization } from '../iam/entities/organization.entity';

export interface ActivityQuery {
  organizationId?: string;
  actorUserId?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  q?: string;
  startDate?: Date;
  endDate?: Date;
  page: number;
  limit: number;
  skip: number;
}

export interface ActivityRecordInput {
  organization_id?: string | null;
  actor_user_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  actor_role?: string | null;
  method: string;
  path: string;
  action: string;
  resource_type?: string | null;
  resource_id?: string | null;
  status_code?: number | null;
  duration_ms?: number | null;
  ip_address?: string | null;
  user_agent?: string | null;
  request_id?: string | null;
}

@Injectable()
export class ActivityService implements OnModuleDestroy {
  private readonly logger = new Logger(ActivityService.name);
  private pending: ActivityRecordInput[] = [];
  private flushTimer: NodeJS.Timeout | null = null;
  private flushing = false;

  constructor(
    @InjectRepository(ActivityEvent)
    private readonly repo: Repository<ActivityEvent>,
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
  ) {}

  /**
   * Never let ledger trouble break the request that produced it.
   *
   * Events are buffered for at most half a second and inserted in batches.
   * A per-request INSERT consumed a pool connection for every write — a probe
   * or integration burst queued requests behind the ledger. The buffer keeps
   * accountability while making the ledger nearly free under load.
   */
  record(input: ActivityRecordInput): void {
    this.pending.push(input);
    this.scheduleFlush(this.pending.length >= 100 ? 0 : 500);
  }

  private scheduleFlush(delayMs: number): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delayMs);
    this.flushTimer.unref?.();
  }

  private async flush(): Promise<void> {
    if (this.flushing || this.pending.length === 0) return;
    this.flushing = true;
    const batch = this.pending.splice(0, 100);
    try {
      await this.repo.insert(
        batch.map((input) => ({
          organization_id: input.organization_id || null,
          actor_user_id: input.actor_user_id || null,
          actor_name: input.actor_name || null,
          actor_email: input.actor_email || null,
          actor_role: input.actor_role || null,
          method: input.method.slice(0, 10),
          path: input.path.slice(0, 500),
          action: input.action.slice(0, 50),
          resource_type: input.resource_type
            ? input.resource_type.slice(0, 100)
            : null,
          resource_id: input.resource_id
            ? String(input.resource_id).slice(0, 100)
            : null,
          status_code: input.status_code ?? null,
          duration_ms: input.duration_ms ?? null,
          ip_address: input.ip_address ? input.ip_address.slice(0, 200) : null,
          user_agent: input.user_agent ? input.user_agent.slice(0, 500) : null,
          request_id: input.request_id ? input.request_id.slice(0, 100) : null,
        })),
      );
    } catch (error: any) {
      this.logger.warn(
        `Activity ledger batch write failed (${batch.length} events): ${
          error?.message || error
        }`,
      );
    } finally {
      this.flushing = false;
    }
    if (this.pending.length > 0) this.scheduleFlush(0);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    // Drain the buffer (batches of 100) before the process exits.
    for (let i = 0; i < 100 && this.pending.length > 0; i++) {
      await this.flush();
    }
  }

  async list(query: ActivityQuery): Promise<{
    items: ActivityEvent[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const qb = this.applyFilters(this.repo.createQueryBuilder('a'), query);
    const [items, total] = await qb
      .orderBy('a.created_at', 'DESC')
      .skip(query.skip)
      .take(query.limit)
      .getManyAndCount();

    return {
      items,
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  /** Platform view: same ledger, no tenant fence, plus organisation labels. */
  async listAll(query: ActivityQuery): Promise<{
    items: Array<ActivityEvent & { organization_name?: string | null }>;
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const result = await this.list(query);
    const orgIds = [
      ...new Set(
        result.items
          .map((item) => item.organization_id)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const orgs = orgIds.length
      ? await this.orgRepo.find({
          where: { id: In(orgIds) },
          select: ['id', 'name'],
        })
      : [];
    const names = new Map(orgs.map((org) => [org.id, org.name]));
    return {
      ...result,
      items: result.items.map((item) => ({
        ...item,
        organization_name: item.organization_id
          ? names.get(item.organization_id) || null
          : null,
      })),
    };
  }

  /** Per-member rollup used by the owner/admin accountability dashboard. */
  async memberSummary(
    organizationId: string,
    options: { startDate?: Date; endDate?: Date; days?: number } = {},
  ): Promise<
    Array<{
      actor_user_id: string | null;
      actor_name: string | null;
      actor_email: string | null;
      actor_role: string | null;
      total: number;
      creates: number;
      updates: number;
      deletes: number;
      other: number;
      last_active_at: Date | null;
    }>
  > {
    const qb = this.repo
      .createQueryBuilder('a')
      .select('a.actor_user_id', 'actor_user_id')
      .addSelect('MAX(a.actor_name)', 'actor_name')
      .addSelect('MAX(a.actor_email)', 'actor_email')
      .addSelect('MAX(a.actor_role)', 'actor_role')
      // CAST(... AS INTEGER) works on both PostgreSQL and the SQLite
      // development database; the PostgreSQL-only `::int` shorthand broke
      // local member summaries.
      .addSelect('CAST(COUNT(*) AS INTEGER)', 'total')
      .addSelect(
        "CAST(SUM(CASE WHEN a.action = 'create' THEN 1 ELSE 0 END) AS INTEGER)",
        'creates',
      )
      .addSelect(
        "CAST(SUM(CASE WHEN a.action = 'update' THEN 1 ELSE 0 END) AS INTEGER)",
        'updates',
      )
      .addSelect(
        "CAST(SUM(CASE WHEN a.action = 'delete' THEN 1 ELSE 0 END) AS INTEGER)",
        'deletes',
      )
      .addSelect(
        "CAST(SUM(CASE WHEN a.action NOT IN ('create','update','delete') THEN 1 ELSE 0 END) AS INTEGER)",
        'other',
      )
      .addSelect('MAX(a.created_at)', 'last_active_at')
      .where('a.organization_id = :organizationId', { organizationId });

    if (options.startDate) {
      qb.andWhere('a.created_at >= :startDate', {
        startDate: options.startDate,
      });
    }
    if (options.endDate) {
      qb.andWhere('a.created_at <= :endDate', { endDate: options.endDate });
    }
    if (
      !options.startDate &&
      !options.endDate &&
      Number.isFinite(Number(options.days)) &&
      Number(options.days) > 0
    ) {
      const days = Math.min(Math.floor(Number(options.days)), 365);
      qb.andWhere('a.created_at >= :since', {
        since: new Date(Date.now() - days * 24 * 60 * 60 * 1000),
      });
    }

    const rows = await qb
      .groupBy('a.actor_user_id')
      .orderBy('MAX(a.created_at)', 'DESC')
      .getRawMany();

    return rows.map((row) => ({
      actor_user_id: row.actor_user_id || null,
      actor_name: row.actor_name || null,
      actor_email: row.actor_email || null,
      actor_role: row.actor_role || null,
      total: Number(row.total) || 0,
      creates: Number(row.creates) || 0,
      updates: Number(row.updates) || 0,
      deletes: Number(row.deletes) || 0,
      other: Number(row.other) || 0,
      last_active_at: row.last_active_at ? new Date(row.last_active_at) : null,
    }));
  }

  /** Full "who touched this record" trail for a deal, document or connection. */
  async resourceTrail(
    organizationId: string | null,
    resourceType: string,
    resourceId: string,
  ): Promise<ActivityEvent[]> {
    const qb = this.repo
      .createQueryBuilder('a')
      .where('a.resource_type = :resourceType', { resourceType })
      .andWhere('a.resource_id = :resourceId', { resourceId })
      .orderBy('a.created_at', 'ASC')
      .take(200);
    if (organizationId) {
      qb.andWhere('a.organization_id = :organizationId', { organizationId });
    }
    return qb.getMany();
  }

  private applyFilters(
    qb: ReturnType<Repository<ActivityEvent>['createQueryBuilder']>,
    query: ActivityQuery,
  ) {
    if (query.organizationId) {
      qb.andWhere('a.organization_id = :organizationId', {
        organization_id: query.organizationId,
      });
    }
    if (query.actorUserId) {
      qb.andWhere('a.actor_user_id = :actorUserId', {
        actor_user_id: query.actorUserId,
      });
    }
    if (query.action) {
      qb.andWhere('a.action = :action', { action: query.action });
    }
    if (query.resourceType) {
      qb.andWhere('a.resource_type = :resourceType', {
        resource_type: query.resourceType,
      });
    }
    if (query.resourceId) {
      qb.andWhere('a.resource_id = :resourceId', {
        resource_id: query.resourceId,
      });
    }
    if (query.q?.trim()) {
      const q = `%${query.q.trim().toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(a.path) LIKE :q OR LOWER(a.resource_type) LIKE :q OR LOWER(a.resource_id) LIKE :q OR LOWER(a.actor_email) LIKE :q OR LOWER(a.actor_name) LIKE :q)',
        { q },
      );
    }
    if (query.startDate) {
      qb.andWhere('a.created_at >= :startDate', {
        startDate: query.startDate,
      });
    }
    if (query.endDate) {
      qb.andWhere('a.created_at <= :endDate', { endDate: query.endDate });
    }
    return qb;
  }
}
