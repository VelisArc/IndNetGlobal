import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, EntityManager } from 'typeorm';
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

  /** Read a stable, bounded resource trail, preserving database timestamp precision. */
  async resourceHistory(organizationId: string, resourceType: string, resourceId: string, limit = 50, cursor?: string) {
    if (!organizationId || !resourceType || resourceType.length > 100 || !resourceId ||
        resourceId.length > 255 || /[\x00-\x1f\x7f]/.test(resourceType + resourceId) ||
        !Number.isInteger(limit) || limit < 1 || limit > 1000)
      throw new BadRequestException('Invalid resource history request');
    const scope = crypto.createHash('sha256').update(JSON.stringify([organizationId, resourceType, resourceId])).digest('hex');
    let position: { time: string; id: string; asOf: string } | undefined;
    if (cursor !== undefined) {
      try {
        if (typeof cursor !== 'string' || cursor.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new Error();
        const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
        if (decoded.scope !== scope || typeof decoded.time !== 'string' ||
            !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d{1,6})?$/.test(decoded.time) ||
            typeof decoded.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(decoded.id) ||
            typeof decoded.asOf !== 'string' || !Number.isFinite(Date.parse(decoded.asOf)) ||
            new Date(decoded.asOf).toISOString() !== decoded.asOf || Date.parse(decoded.asOf) > Date.now() + 5000)
          throw new Error();
        position = decoded;
      } catch { throw new BadRequestException('Invalid resource history cursor'); }
    }
    const asOf = position?.asOf || new Date().toISOString();
    const query = this.filteredQuery({ organizationId, resourceType, resourceId })
      .andWhere('log.created_at <= :asOf', { asOf: new Date(asOf) })
      .addSelect('CAST(log.created_at AS TEXT)', 'cursor_time')
      .orderBy('log.created_at', 'DESC').addOrderBy('log.id', 'DESC').limit(limit + 1);
    if (position) query.andWhere('(log.created_at < :time OR (log.created_at = :time AND log.id < :id))',
      { time: position.time, id: position.id });
    const { entities, raw } = await query.getRawAndEntities();
    const hasMore = entities.length > limit;
    const items = entities.slice(0, limit);
    const nextCursor = hasMore ? Buffer.from(JSON.stringify({ scope, asOf,
      time: raw[limit - 1].cursor_time, id: items[limit - 1].id })).toString('base64url') : null;
    return { items, next_cursor: nextCursor, as_of: asOf };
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
  ) {
    if (!organizationId || !Number.isInteger(hoursWindow) || hoursWindow < 1 || hoursWindow > 2160)
      throw new BadRequestException('Invalid anomaly scan window');
    const end = new Date();
    const start = new Date(end.getTime() - hoursWindow * 3600 * 1000);
    const base = () => this.filteredQuery({ organizationId, startDate: start, endDate: end });
    const postgres = this.auditLogRepository.manager.connection.options.type === 'postgres';
    // Audit timestamps are stored in UTC. Match literal substrings consistently on both databases.
    const hour = postgres ? 'EXTRACT(HOUR FROM log.created_at)' : "CAST(strftime('%H', log.created_at) AS INTEGER)";
    const contains = (term: string) => postgres
      ? "strpos(log.action, '" + term + "') > 0"
      : "instr(log.action, '" + term + "') > 0";
    const events = (condition: string, withHour = false) => {
      const query = base().select('log.actor_user_id', 'actor').addSelect('log.action', 'action')
        .addSelect('log.created_at', 'at').andWhere(condition)
        .orderBy('log.created_at', 'DESC').addOrderBy('log.id', 'DESC').limit(51);
      if (withHour) query.addSelect(hour, 'hour');
      return query.getRawMany();
    };
    const identifier = "COALESCE(NULLIF(log.ip_address, ''), NULLIF(log.actor_user_id, ''), 'unknown')";
    const [total, unusual, actors, bulk, sensitive, failures] = await Promise.all([
      base().getCount(),
      events(hour + ' < 6', true),
      base().select('log.actor_user_id', 'actor_id').addSelect('COUNT(*)', 'count')
        .andWhere("log.actor_user_id IS NOT NULL AND log.actor_user_id <> ''")
        .groupBy('log.actor_user_id').having('COUNT(*) > 100')
        .orderBy('count', 'DESC').addOrderBy('log.actor_user_id', 'ASC').limit(101).getRawMany(),
      events(contains('bulk_')),
      events('(' + ['delete', 'permission', 'admin'].map(contains).join(' OR ') + ')'),
      base().select(identifier, 'identifier').addSelect('COUNT(*)', 'count')
        .addSelect('MIN(log.created_at)', 'first_attempt').addSelect('MAX(log.created_at)', 'last_attempt')
        .andWhere('log.action IN (:...failed)', { failed: ['auth.login_failed', 'auth.failed_login'] })
        .groupBy(identifier).having('COUNT(*) >= 3')
        .orderBy('count', 'DESC').addOrderBy('identifier', 'ASC').limit(101).getRawMany(),
    ]);
    const timestamp = (value: Date | string) => {
      if (value instanceof Date) return value.toISOString();
      const normalized = value.replace(' ', 'T');
      return new Date(/[zZ]|[+-]\d\d:\d\d$/.test(normalized) ? normalized : normalized + 'Z').toISOString();
    };
    const event = (row: any) => ({ actor: row.actor, action: row.action, at: timestamp(row.at) });
    return {
      unusual_hour_activity: unusual.slice(0, 50).map(row => ({ ...event(row), hour: Number(row.hour) })),
      high_frequency_actors: actors.slice(0, 100).map(row => ({ actor_id: row.actor_id,
        count: Number(row.count), severity: Number(row.count) > 500 ? 'high' : 'medium' })),
      bulk_operations: bulk.slice(0, 50).map(event),
      suspicious_actions: sensitive.slice(0, 50).map(event),
      failed_login_clusters: failures.slice(0, 100).map(row => ({ identifier: row.identifier,
        count: Number(row.count), first_attempt: timestamp(row.first_attempt), last_attempt: timestamp(row.last_attempt) })),
      coverage: { start: start.toISOString(), end: end.toISOString(), scanned: total, hour_timezone: 'UTC',
        truncated: { unusual_hour_activity: unusual.length > 50, high_frequency_actors: actors.length > 100,
          bulk_operations: bulk.length > 50, suspicious_actions: sensitive.length > 50,
          failed_login_clusters: failures.length > 100 } },
    };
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
