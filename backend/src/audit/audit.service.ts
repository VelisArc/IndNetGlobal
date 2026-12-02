import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThan } from 'typeorm';
import * as crypto from 'crypto';
import { AuditLog } from './entities/audit-log.entity';
import { AuditIntegrityCheckpoint } from './entities/audit-integrity-checkpoint.entity';

export interface AuditLogQuery {
  organization_id: string;
  actorUserId?: string;
  action?: string;
  resourceType?: string;
  resourceId?: string;
  /** Free-text search across action, resource type and resource id. */
  q?: string;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  limit?: number;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @InjectRepository(AuditIntegrityCheckpoint)
    private readonly checkpointRepository: Repository<AuditIntegrityCheckpoint>,
  ) {}

  /**
   * Write one audit event.
   *
   * The canonical shape is snake_case (`organization_id`). Several domain
   * modules were authored against the camelCase spelling used by the
   * read-side query helpers, so both are accepted and normalised here. That
   * keeps every call site tenant-scoped without forcing a rewrite of code
   * that is otherwise correct, and a caller can never silently omit the
   * tenant: if neither spelling carries a value the write is rejected.
   *
   * `entityType`/`entityId`/`userId` are accepted as aliases of
   * `resource_type`/`resource_id`/`actor_user_id` for the same reason.
   */
  async log(params: {
    organization_id?: string;
    organizationId?: string;
    actor_user_id?: string;
    actorUserId?: string;
    userId?: string;
    action: string;
    resource_type?: string;
    resourceType?: string;
    entityType?: string;
    resource_id?: string;
    resourceId?: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
    ip_address?: string;
    ipAddress?: string;
    user_agent?: string;
    userAgent?: string;
  }): Promise<AuditLog> {
    const organizationId = params.organization_id ?? params.organizationId;
    if (!organizationId) {
      throw new BadRequestException(
        'organization_id is required to write an audit event',
      );
    }
    const resourceType = params.resource_type ?? params.resourceType ?? params.entityType;
    const resourceId = params.resource_id ?? params.resourceId ?? params.entityId;
    if (!resourceType || !resourceId) {
      throw new BadRequestException(
        'resource_type and resource_id are required to write an audit event',
      );
    }
    const entity = this.auditLogRepository.create({
      organization_id: organizationId,
      actor_user_id:
        params.actor_user_id ?? params.actorUserId ?? params.userId ?? null,
      action: params.action,
      resource_type: resourceType,
      resource_id: resourceId,
      metadata: params.metadata || null,
      ip_address: params.ip_address ?? params.ipAddress ?? null,
      user_agent: params.user_agent ?? params.userAgent ?? null,
    });

    const saved = await this.auditLogRepository.save(entity);
    return saved;
  }

  async findByOrganization(params: AuditLogQuery): Promise<{
    logs: AuditLog[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const {
      organization_id,
      actorUserId,
      action,
      resourceType,
      resourceId,
      q,
      startDate,
      endDate,
      page = 1,
      limit = 50,
    } = params;

    const qb = this.auditLogRepository
      .createQueryBuilder('log')
      .where('log.organization_id = :organizationId', {
        organizationId: organization_id,
      });

    if (actorUserId)
      qb.andWhere('log.actor_user_id = :actorUserId', { actorUserId });
    if (action) qb.andWhere('log.action = :action', { action });
    if (resourceType)
      qb.andWhere('log.resource_type = :resourceType', { resourceType });
    if (resourceId)
      qb.andWhere('log.resource_id = :resourceId', { resourceId });
    if (startDate && endDate) {
      qb.andWhere('log.created_at BETWEEN :startDate AND :endDate', {
        startDate,
        endDate,
      });
    } else if (startDate) {
      qb.andWhere('log.created_at > :startDate', { startDate });
    } else if (endDate) {
      // An end date alone used to be ignored, which silently returned logs
      // after the requested window.
      qb.andWhere('log.created_at < :endDate', { endDate });
    }
    if (q && q.trim()) {
      const term = `%${q.trim()}%`;
      qb.andWhere(
        '(log.action LIKE :term OR log.resource_type LIKE :term OR log.resource_id LIKE :term)',
        { term },
      );
    }

    const [logs, total] = await qb
      .orderBy('log.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    // `totalPages` is what the audit views paginate on; the admin endpoint
    // already returned it, so the tenant endpoint must not omit it.
    return {
      logs,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async findByResource(
    organizationId: string,
    resourceType: string,
    resourceId: string,
  ): Promise<AuditLog[]> {
    return this.auditLogRepository.find({
      where: {
        organization_id: organizationId,
        resource_type: resourceType,
        resource_id: resourceId,
      },
      order: { created_at: 'DESC' },
    });
  }

  async getActionSummary(params: {
    organization_id: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<{
    totalActions: number;
    actionsByType: Record<string, number>;
    actionsByUser: Record<string, number>;
    actionsByResource: Record<string, number>;
  }> {
    const { organization_id, startDate, endDate } = params;
    const where: any = { organization_id };
    if (startDate && endDate) where.created_at = Between(startDate, endDate);

    const logs = await this.auditLogRepository.find({ where, take: 5000 });

    const actionsByType: Record<string, number> = {};
    const actionsByUser: Record<string, number> = {};
    const actionsByResource: Record<string, number> = {};

    for (const log of logs) {
      actionsByType[log.action] = (actionsByType[log.action] || 0) + 1;
      if (log.actor_user_id) {
        actionsByUser[log.actor_user_id] =
          (actionsByUser[log.actor_user_id] || 0) + 1;
      }
      actionsByResource[log.resource_type] =
        (actionsByResource[log.resource_type] || 0) + 1;
    }

    return {
      totalActions: logs.length,
      actionsByType,
      actionsByUser,
      actionsByResource,
    };
  }

  async generateReport(params: {
    organization_id: string;
    startDate?: Date;
    endDate?: Date;
  }): Promise<{
    period: { start: Date | null; end: Date | null };
    total_actions: number;
    unique_actors: number;
    unique_resources: number;
    actions_by_domain: Record<string, number>;
    top_actors: { actor_id: string; count: number }[];
    top_resources: { resource_type: string; count: number }[];
    activity_timeline: { date: string; count: number }[];
  }> {
    const { organization_id, startDate, endDate } = params;
    const where: any = { organization_id };
    if (startDate && endDate) where.created_at = Between(startDate, endDate);

    const logs = await this.auditLogRepository.find({
      where,
      order: { created_at: 'ASC' },
      take: 10000,
    });

    const uniqueActors = new Set<string>();
    const uniqueResources = new Set<string>();
    const actionsByDomain: Record<string, number> = {};
    const actorCounts: Record<string, number> = {};
    const resourceCounts: Record<string, number> = {};
    const timelineCounts: Record<string, number> = {};

    for (const log of logs) {
      if (log.actor_user_id) uniqueActors.add(log.actor_user_id);
      uniqueResources.add(`${log.resource_type}:${log.resource_id}`);

      const domain = log.action.split('.')[0] || log.resource_type;
      actionsByDomain[domain] = (actionsByDomain[domain] || 0) + 1;

      if (log.actor_user_id) {
        actorCounts[log.actor_user_id] =
          (actorCounts[log.actor_user_id] || 0) + 1;
      }

      resourceCounts[log.resource_type] =
        (resourceCounts[log.resource_type] || 0) + 1;

      const dateKey =
        log.created_at instanceof Date
          ? log.created_at.toISOString().split('T')[0]
          : new Date(log.created_at).toISOString().split('T')[0];
      timelineCounts[dateKey] = (timelineCounts[dateKey] || 0) + 1;
    }

    const topActors = Object.entries(actorCounts)
      .map(([actor_id, count]) => ({ actor_id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topResources = Object.entries(resourceCounts)
      .map(([resource_type, count]) => ({ resource_type, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const activityTimeline = Object.entries(timelineCounts)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      period: { start: startDate || null, end: endDate || null },
      total_actions: logs.length,
      unique_actors: uniqueActors.size,
      unique_resources: uniqueResources.size,
      actions_by_domain: actionsByDomain,
      top_actors: topActors,
      top_resources: topResources,
      activity_timeline: activityTimeline,
    };
  }

  // ============================================================
  // CSV Export
  // ============================================================

  async exportToCSV(
    params: AuditLogQuery,
  ): Promise<{ filename: string; content: string; mime_type: string }> {
    // Export the whole filtered result set, not the first page of the default
    // 50-row query. The previous call silently truncated the evidence pack.
    const { logs } = await this.findByOrganization({
      ...params,
      page: 1,
      limit: 100000,
    });
    const headers = [
      'ID',
      'Timestamp',
      'Actor',
      'Action',
      'Resource Type',
      'Resource ID',
      'IP Address',
      'User Agent',
      'Metadata',
    ];
    const escape = (v: any) => {
      if (v == null) return '';
      let s = typeof v === 'object' ? JSON.stringify(v) : String(v);
      // Neutralise spreadsheet formula injection on export.
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[,"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = logs.map((l) =>
      [
        l.id,
        l.created_at,
        l.actor_user_id || 'system',
        l.action,
        l.resource_type,
        l.resource_id,
        l.ip_address || '',
        l.user_agent || '',
        l.metadata || '',
      ]
        .map(escape)
        .join(','),
    );
    const csv = [headers.join(','), ...rows].join('\n');
    return {
      filename: `audit-logs-${new Date().toISOString().split('T')[0]}.csv`,
      content: csv,
      mime_type: 'text/csv',
    };
  }

  // ============================================================
  // Anomaly Detection (heuristic)
  // ============================================================

  async detectAnomalies(
    organizationId: string,
    hoursWindow: number = 24,
  ): Promise<{
    unusual_hour_activity: any[];
    high_frequency_actors: any[];
    bulk_operations: any[];
    suspicious_actions: any[];
    failed_login_clusters: any[];
  }> {
    const since = new Date(Date.now() - hoursWindow * 3600 * 1000);
    const logs = await this.auditLogRepository.find({
      where: { organization_id: organizationId, created_at: MoreThan(since) },
      take: 10000,
    });
    const unusualHourActivity: any[] = [];
    const actorCounts: Record<string, number> = {};
    const bulkOps: any[] = [];
    const suspicious: any[] = [];
    const failedLogins: any[] = [];
    for (const log of logs) {
      const hour = new Date(log.created_at).getHours();
      if (hour < 6 || hour > 23) {
        unusualHourActivity.push({
          actor: log.actor_user_id,
          action: log.action,
          at: log.created_at,
          hour,
        });
      }
      if (log.actor_user_id)
        actorCounts[log.actor_user_id] =
          (actorCounts[log.actor_user_id] || 0) + 1;
      if (log.action?.includes('bulk_'))
        bulkOps.push({
          actor: log.actor_user_id,
          action: log.action,
          at: log.created_at,
        });
      if (
        log.action?.includes('delete') ||
        log.action?.includes('permission') ||
        log.action?.includes('admin')
      ) {
        suspicious.push({
          actor: log.actor_user_id,
          action: log.action,
          at: log.created_at,
        });
      }
      if (log.action === 'auth.failed_login')
        failedLogins.push({
          actor: log.actor_user_id,
          ip: log.ip_address,
          at: log.created_at,
        });
    }
    const highFrequencyActors = Object.entries(actorCounts)
      .filter(([_, c]) => c > 100)
      .map(([actor_id, count]) => ({
        actor_id,
        count,
        severity: count > 500 ? 'high' : 'medium',
      }));
    const failedLoginClusters = this.clusterFailedLogins(failedLogins);
    return {
      unusual_hour_activity: unusualHourActivity.slice(0, 50),
      high_frequency_actors: highFrequencyActors,
      bulk_operations: bulkOps.slice(0, 50),
      suspicious_actions: suspicious.slice(0, 50),
      failed_login_clusters: failedLoginClusters,
    };
  }

  private clusterFailedLogins(failures: any[]): any[] {
    const clusters: Record<string, any[]> = {};
    for (const f of failures) {
      const key = f.ip || f.actor || 'unknown';
      if (!clusters[key]) clusters[key] = [];
      clusters[key].push(f);
    }
    return Object.entries(clusters)
      .filter(([_, arr]) => arr.length >= 3)
      .map(([key, arr]) => ({
        identifier: key,
        count: arr.length,
        first_attempt: arr[0]?.at,
        last_attempt: arr[arr.length - 1]?.at,
      }));
  }

  // ============================================================
  // Immutability Verification
  // ============================================================

  async verifyImmutability(
    organizationId: string,
    startDate?: Date,
    endDate?: Date,
    actorId?: string,
  ): Promise<{
    verified: boolean;
    baseline_created: boolean;
    total_logs: number;
    checksum: string;
    checkpoint_at?: Date;
    checkpoint_checksum?: string;
    verified_at: Date;
  }> {
    const latest = await this.checkpointRepository.findOne({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC' },
    });

    if (!latest) {
      // First run establishes the baseline. Only rows up to `rangeEnd` are
      // sealed, so normal new audit entries do not invalidate it later.
      const rangeStart = startDate ?? null;
      const rangeEnd = endDate ?? new Date();
      const sealed = await this.loadAuditRange(
        organizationId,
        rangeStart,
        rangeEnd,
      );
      const checksum = this.auditChecksum(sealed);
      await this.checkpointRepository.save(
        this.checkpointRepository.create({
          organization_id: organizationId,
          range_start: rangeStart,
          range_end: rangeEnd,
          total_logs: sealed.length,
          checksum,
          created_by: actorId ?? null,
        }),
      );
      return {
        verified: true,
        baseline_created: true,
        total_logs: sealed.length,
        checksum,
        checkpoint_at: rangeEnd,
        verified_at: new Date(),
      };
    }

    const current = await this.loadAuditRange(
      organizationId,
      latest.range_start ? new Date(latest.range_start) : null,
      new Date(latest.range_end),
    );
    const checksum = this.auditChecksum(current);
    const verified =
      current.length === Number(latest.total_logs) &&
      checksum === latest.checksum;
    return {
      verified,
      baseline_created: false,
      total_logs: current.length,
      checksum,
      checkpoint_at: latest.range_end,
      checkpoint_checksum: latest.checksum,
      verified_at: new Date(),
    };
  }

  private async loadAuditRange(
    organizationId: string,
    startDate: Date | null,
    endDate: Date,
  ): Promise<AuditLog[]> {
    const where: any = { organization_id: organizationId };
    where.created_at = startDate
      ? Between(startDate, endDate)
      : Between(new Date(0), endDate);
    const logs = await this.auditLogRepository.find({
      where,
      order: { id: 'ASC' },
      take: 100000,
    });
    return logs;
  }

  private auditChecksum(logs: AuditLog[]): string {
    const hash = crypto.createHash('sha256');
    for (const log of logs) {
      hash.update(
        `${log.id}|${log.created_at?.toISOString()}|${log.action}|${log.resource_id}|${JSON.stringify(log.metadata || {})}`,
      );
    }
    return hash.digest('hex');
  }

  // ============================================================
  // Login History Aggregation
  // ============================================================

  async getLoginHistory(
    organizationId: string,
    userId?: string,
    limit: number = 100,
  ): Promise<AuditLog[]> {
    const where: any = {
      organization_id: organizationId,
      action: 'auth.login',
    };
    if (userId) where.actor_user_id = userId;
    return this.auditLogRepository.find({
      where,
      order: { created_at: 'DESC' },
      take: limit,
    });
  }
}
