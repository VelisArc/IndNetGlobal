import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThan, EntityManager } from 'typeorm';
import * as crypto from 'crypto';
import { AuditLog } from './entities/audit-log.entity';
import { AuditIntegrityCheckpoint } from './entities/audit-integrity-checkpoint.entity';
import { auditCheckpointEvidence, authenticateAuditCheckpoint, signAuditCheckpoint } from './audit-checkpoint-signature';

export interface AuditLogQuery {
  organizationId: string;
  actorUserId?: string;
  action?: string;
  actionKind?: string;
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

  async log(params: {
    organization_id: string;
    actor_user_id?: string;
    action: string;
    resource_type: string;
    resource_id: string;
    metadata?: Record<string, unknown>;
    ip_address?: string;
    user_agent?: string;
  }, manager?: EntityManager): Promise<AuditLog> {
    const repository = manager?.getRepository(AuditLog) ?? this.auditLogRepository;
    const entity = repository.create({
      organization_id: params.organization_id,
      actor_user_id: params.actor_user_id,
      action: params.action,
      resource_type: params.resource_type,
      resource_id: params.resource_id,
      metadata: params.metadata || null,
      ip_address: params.ip_address || null,
      user_agent: params.user_agent || null,
    });

    const saved = await repository.save(entity);
    return saved;
  }

  async findByOrganization(params: AuditLogQuery): Promise<{
    logs: AuditLog[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const { page = 1, limit = 50 } = params;
    const qb = this.filteredQuery(params);

    const [logs, total] = await qb
      .orderBy('log.created_at', 'DESC').addOrderBy('log.id', 'DESC')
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

  private filteredQuery(params: AuditLogQuery, includeDeleted = false) {
    const { organizationId, actorUserId, action, actionKind, resourceType, resourceId, q, startDate, endDate } = params;
    if (!organizationId) throw new BadRequestException('Workspace required');
    if (startDate && endDate && startDate > endDate) throw new BadRequestException('Invalid date range');
    const qb = this.auditLogRepository.createQueryBuilder('log')
      .where('log.organization_id = :organizationId', { organizationId });
    if (includeDeleted) qb.withDeleted();
    if (actorUserId) qb.andWhere('log.actor_user_id = :actorUserId', { actorUserId });
    if (action) qb.andWhere('log.action = :action', { action });
    if (actionKind) {
      const kinds: Record<string, string[]> = { create: ['create', 'created'], update: ['update', 'updated'], delete: ['delete', 'deleted'], approve: ['approve', 'approved'] };
      if (!Object.prototype.hasOwnProperty.call(kinds, actionKind)) throw new BadRequestException('Invalid action kind');
      const clauses = kinds[actionKind].map((kind, i) => { qb.setParameter('kind' + i, kind); qb.setParameter('suffix' + i, '%.' + kind); return '(log.action = :kind' + i + ' OR log.action LIKE :suffix' + i + ')'; });
      qb.andWhere('(' + clauses.join(' OR ') + ')');
    }
    if (resourceType) qb.andWhere('log.resource_type = :resourceType', { resourceType });
    if (resourceId) qb.andWhere('log.resource_id = :resourceId', { resourceId });
    if (startDate) qb.andWhere('log.created_at >= :startDate', { startDate });
    if (endDate) qb.andWhere('log.created_at <= :endDate', { endDate });
    if (typeof q === 'string' && q.trim()) {
      const term = '%' + q.trim().slice(0, 200).replace(/[!%_]/g, '!$&') + '%';
      qb.andWhere("(log.action LIKE :term ESCAPE '!' OR log.resource_type LIKE :term ESCAPE '!' OR log.resource_id LIKE :term ESCAPE '!')", { term });
    }
    return qb;
  }

  async getActionSummary(params: AuditLogQuery) {
    const grouped = async (field: 'action' | 'actor_user_id' | 'resource_type') => {
      const rows = await this.filteredQuery(params).select('log.' + field, 'value')
        .addSelect('COUNT(*)', 'count').groupBy('log.' + field).getRawMany();
      const counts: Record<string, number> = Object.create(null);
      for (const row of rows) if (row.value != null) counts[row.value] = Number(row.count);
      return counts;
    };
    const [actionsByType, actionsByUser, actionsByResource] = await Promise.all([
      grouped('action'), grouped('actor_user_id'), grouped('resource_type'),
    ]);
    return { totalActions: Object.values(actionsByType).reduce((a, b) => a + b, 0),
      actionsByType, actionsByUser, actionsByResource };
  }

  async generateReport(params: AuditLogQuery) {
    const summary = await this.getActionSummary(params);
    const distinct = this.filteredQuery(params).select('log.resource_type', 'resource_type').distinct(true)
      .addSelect('log.resource_id', 'resource_id');
    const resources = await this.auditLogRepository.manager.createQueryBuilder()
      .select('COUNT(*)', 'count').from('(' + distinct.getQuery() + ')', 'resources')
      .setParameters(distinct.getParameters()).getRawOne();
    const timeline = await this.filteredQuery(params)
      .select('SUBSTR(CAST(log.created_at AS TEXT), 1, 10)', 'day')
      .addSelect('COUNT(*)', 'count').groupBy('SUBSTR(CAST(log.created_at AS TEXT), 1, 10)')
      .orderBy('day', 'ASC').getRawMany();
    const domains: Record<string, number> = Object.create(null);
    for (const [action, count] of Object.entries(summary.actionsByType)) {
      const domain = action.split('.')[0]; domains[domain] = (domains[domain] || 0) + count;
    }
    const top = (counts: Record<string, number>) => Object.entries(counts)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 10);
    return { period: { start: params.startDate || null, end: params.endDate || null },
      total_actions: summary.totalActions, unique_actors: Object.keys(summary.actionsByUser).length,
      unique_resources: Number(resources?.count || 0), actions_by_domain: domains,
      top_actors: top(summary.actionsByUser).map(([actor_id, count]) => ({ actor_id, count })),
      top_resources: top(summary.actionsByResource).map(([resource_type, count]) => ({ resource_type, count })),
      activity_timeline: timeline.map(row => ({ date: row.day, count: Number(row.count) })) };
  }

  // ============================================================
  // CSV Export
  // ============================================================

  /** Stream a fixed time range using a stable, lossless keyset cursor. */
  async *exportCSV(params: AuditLogQuery): AsyncGenerator<string> {
    const range = { ...params, endDate: params.endDate || new Date() };
    const escape = (value: unknown) => {
      if (value == null) return '';
      let text = typeof value === 'object' ? JSON.stringify(value) : String(value);
      if (/^[\s]*[=+\-@]|^[\t\r]/.test(text)) text = "'" + text;
      return /[,"\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
    };
    yield 'ID,Timestamp,Actor,Action,Resource Type,Resource ID,IP Address,User Agent,Metadata\r\n';
    let cursor: { time: string; id: string } | undefined;
    for (;;) {
      const query = this.filteredQuery(range).select('log.id', 'id')
        .addSelect('CAST(log.created_at AS TEXT)', 'time')
        .addSelect('log.actor_user_id', 'actor').addSelect('log.action', 'action')
        .addSelect('log.resource_type', 'resource_type').addSelect('log.resource_id', 'resource_id')
        .addSelect('log.ip_address', 'ip').addSelect('log.user_agent', 'agent')
        .addSelect('log.metadata', 'metadata').orderBy('log.created_at', 'DESC')
        .addOrderBy('log.id', 'DESC').limit(1000);
      if (cursor) query.andWhere('(log.created_at < :time OR (log.created_at = :time AND log.id < :id))', cursor);
      const rows = await query.getRawMany();
      if (!rows.length) return;
      yield rows.map(row => [row.id, row.time, row.actor || 'system', row.action, row.resource_type,
        row.resource_id, row.ip, row.agent, row.metadata].map(escape).join(',')).join('\r\n') + '\r\n';
      const last = rows[rows.length - 1]; cursor = { time: last.time, id: last.id };
      if (rows.length < 1000) return;
    }
  }

  async exportToCSV(params: AuditLogQuery) {
    const chunks: string[] = [];
    for await (const chunk of this.exportCSV(params)) chunks.push(chunk);
    return { filename: 'audit-logs-' + new Date().toISOString().slice(0, 10) + '.csv',
      content: chunks.join(''), mime_type: 'text/csv' };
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

  async verifyImmutability(organizationId: string, startDate?: Date, endDate?: Date, actorId?: string, createNew = false) {
    if (!organizationId) throw new BadRequestException('Workspace required');
    const now = new Date();
    if ((startDate && endDate && startDate > endDate) || (endDate && endDate > now) || (startDate && startDate > (endDate || now)))
      throw new BadRequestException('Checkpoint range must end in the past and be in ascending order');
    return this.auditLogRepository.manager.transaction(async manager => {
      if (manager.connection.options.type === 'postgres')
        await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['audit-checkpoint:' + organizationId]);
      const checkpoints = manager.getRepository(AuditIntegrityCheckpoint);
      const latest = await checkpoints.createQueryBuilder('checkpoint').addSelect('checkpoint.signature_mac')
        .where('checkpoint.organization_id = :org', { org: organizationId })
        .orderBy('checkpoint.created_at', 'DESC').addOrderBy('checkpoint.id', 'DESC').getOne();
      if (latest) {
        const current = await this.checkCheckpoint(manager, organizationId, latest);
        const verified = current.total === Number(latest.total_logs) && current.checksum === latest.checksum &&
          (current.authentication_status === 'unsigned' || current.authentication_status === 'valid');
        if (!createNew) return { verified, baseline_created: false, checksum_version: latest.checksum_version,
          full_field_coverage: latest.checksum_version >= 2, authentication_status: current.authentication_status,
          total_logs: current.total, checksum: current.checksum,
          checkpoint_at: latest.range_end, checkpoint_checksum: latest.checksum, verified_at: new Date() };
        if (!verified) throw new ConflictException('Existing audit checkpoint failed verification');
      }
      if (!createNew) return { verified: false, baseline_created: false, checksum_version: null, full_field_coverage: false,
        authentication_status: null, total_logs: 0, checksum: null, verified_at: new Date() };
      const rangeStart = startDate || null; const rangeEnd = endDate || now;
      const digest = await this.digestRange(manager, organizationId, rangeStart, rangeEnd);
      const checkpoint = checkpoints.create({ id: crypto.randomUUID(), organization_id: organizationId, range_start: rangeStart,
        range_end: rangeEnd, total_logs: digest.total, checksum: digest.checksum, checksum_version: 3,
        created_by: actorId || null, created_at: new Date() });
      const signature = signAuditCheckpoint(checkpoint);
      if (signature) Object.assign(checkpoint, signature);
      else checkpoint.checksum_version = 2;
      await checkpoints.save(checkpoint);
      return { verified: true, baseline_created: true, checkpoint_id: checkpoint.id, checksum_version: checkpoint.checksum_version, full_field_coverage: true,
        authentication_status: signature ? 'valid' : 'unsigned',
        total_logs: digest.total, checksum: digest.checksum, checkpoint_at: rangeEnd, verified_at: new Date() };
    });
  }

  async listCheckpoints(organizationId: string, page: number, limit: number) {
    if (!organizationId) throw new BadRequestException('Workspace required');
    const [items, total] = await this.checkpointRepository.findAndCount({
      where: { organization_id: organizationId },
      order: { created_at: 'DESC', id: 'DESC' }, skip: (page - 1) * limit, take: limit,
    });
    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async verifyCheckpoint(organizationId: string, id: string) {
    if (!organizationId) throw new BadRequestException('Workspace required');
    return this.checkpointRepository.manager.transaction(async manager => {
      const checkpoint = await manager.getRepository(AuditIntegrityCheckpoint).createQueryBuilder('checkpoint')
        .addSelect('checkpoint.signature_mac').where('checkpoint.id = :id AND checkpoint.organization_id = :org',
          { id, org: organizationId }).getOne();
      if (!checkpoint) throw new NotFoundException('Audit checkpoint not found');
      const current = await this.checkCheckpoint(manager, organizationId, checkpoint);
      return {
        id: checkpoint.id, verified: current.total === Number(checkpoint.total_logs) && current.checksum === checkpoint.checksum &&
          (current.authentication_status === 'unsigned' || current.authentication_status === 'valid'),
        baseline_created: false, checksum_version: checkpoint.checksum_version,
        full_field_coverage: checkpoint.checksum_version >= 2, authentication_status: current.authentication_status, total_logs: current.total,
        checksum: current.checksum, checkpoint_checksum: checkpoint.checksum,
        range_start: checkpoint.range_start, checkpoint_at: checkpoint.range_end, verified_at: new Date(),
        evidence: auditCheckpointEvidence(checkpoint),
      };
    });
  }

  private async checkCheckpoint(manager: EntityManager, organizationId: string, checkpoint: AuditIntegrityCheckpoint) {
    if (checkpoint.checksum_version === 2 || checkpoint.checksum_version === 3)
      return { ...await this.digestRange(manager, organizationId, checkpoint.range_start, checkpoint.range_end),
        authentication_status: authenticateAuditCheckpoint(checkpoint) };
    if (checkpoint.checksum_version !== 1) throw new ConflictException('Unknown audit checksum version');
    const logs = await this.loadAuditRange(organizationId, checkpoint.range_start, checkpoint.range_end);
    return { checksum: this.auditChecksum(logs), total: logs.length,
      authentication_status: authenticateAuditCheckpoint(checkpoint) };
  }

  private async digestRange(manager: EntityManager, organizationId: string, start: Date | null, end: Date) {
    const hash = crypto.createHash('sha256');
    let last: string | undefined; let total = 0;
    for (;;) {
      const qb = manager.getRepository(AuditLog).createQueryBuilder('log').withDeleted()
        .select('log.id', 'id').addSelect('log.organization_id', 'organization_id')
        .addSelect('log.actor_user_id', 'actor').addSelect('log.action', 'action')
        .addSelect('log.resource_type', 'resource_type').addSelect('log.resource_id', 'resource_id')
        .addSelect('log.metadata', 'metadata').addSelect('log.ip_address', 'ip')
        .addSelect('log.user_agent', 'agent').addSelect('CAST(log.created_at AS TEXT)', 'created')
        .addSelect('CAST(log.deleted_at AS TEXT)', 'deleted')
        .where('log.organization_id = :org AND log.created_at <= :end', { org: organizationId, end })
        .orderBy('log.id', 'ASC').limit(1000);
      if (start) qb.andWhere('log.created_at >= :start', { start });
      if (last) qb.andWhere('log.id > :last', { last });
      const rows = await qb.getRawMany();
      for (const row of rows) {
        // Fixed field order and JSON framing prevent ambiguous concatenation.
        hash.update(JSON.stringify([row.id, row.organization_id, row.actor, row.action, row.resource_type,
          row.resource_id, row.metadata, row.ip, row.agent, row.created, row.deleted]) + '\n');
      }
      total += rows.length;
      if (rows.length < 1000) break;
      last = rows[rows.length - 1].id;
    }
    return { checksum: hash.digest('hex'), total };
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
