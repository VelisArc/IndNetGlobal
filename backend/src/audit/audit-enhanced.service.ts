import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThan, LessThan } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { AuditIntegrityCheckpoint } from './entities/audit-integrity-checkpoint.entity';

@Injectable()
export class AuditEnhancedService {
  private readonly logger = new Logger(AuditEnhancedService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @InjectRepository(AuditIntegrityCheckpoint)
    private readonly checkpointRepository: Repository<AuditIntegrityCheckpoint>,
  ) {}

  // ============================================================
  // COMPLIANCE REPORTING
  // ============================================================

  async generateComplianceReport(
    params: {
      organization_id: string;
      startDate?: Date;
      endDate?: Date;
      reportType: 'gdpr' | 'sox' | 'hipaa' | 'nist';
    },
  ): Promise<{
    compliance_status: 'compliant' | 'non-compliant' | 'partial';
    total_audit_events: number;
    required_events_count: number;
    covered_events_count: number;
    missing_events: string[];
    gaps: { start: Date; end: Date }[];
    recommendations: string[];
  }> {
    const { organization_id, startDate, endDate, reportType } = params;

    // Define required event types based on report type
    const requiredEvents: Record<string, string[]> = {
      gdpr: [
        'gdpr.data_access_requested',
        'gdpr.data_deleted',
        'gdpr.data_portability_requested',
        'gdpr.consent_granted',
        'gdpr.consent_revoked',
      ],
      sox: [
        'financial.transaction_created',
        'financial.transaction_modified',
        'financial.transaction_deleted',
        'access.permissions_changed',
        'access.role_assigned',
        'user.account_created',
        'user.account_deleted',
      ],
      hipaa: [
        'phi.accessed',
        'phi.modified',
        'phi.deleted',
        'phi.access_denied',
      ],
      nist: [
        'access.attempt',
        'access.granted',
        'access.denied',
        'auth.login',
        'auth.login_failed',
      ],
    };

    const required = requiredEvents[reportType] || [];

    const where: any = { organization_id };
    if (startDate && endDate) {
      where.created_at = Between(startDate, endDate);
    }

    const logs = await this.auditLogRepository.find({
      where,
      select: ['action', 'created_at'],
    });

    const actions = new Set(logs.map((l) => l.action));
    const missingEvents = required.filter((e) => !actions.has(e));

    // Check for time gaps
    const sortedLogs = logs.sort(
      (a, b) => a.created_at.getTime() - b.created_at.getTime(),
    );
    const gaps: { start: Date; end: Date }[] = [];
    const maxGapHours = 24;

    for (let i = 1; i < sortedLogs.length; i++) {
      const prev = sortedLogs[i - 1].created_at;
      const curr = sortedLogs[i].created_at;
      const diffHours = (curr.getTime() - prev.getTime()) / (1000 * 60 * 60);

      if (diffHours > maxGapHours) {
        gaps.push({ start: prev, end: curr });
      }
    }

    const coveredCount = required.filter((e) => actions.has(e)).length;
    const complianceStatus =
      coveredCount === required.length
        ? 'compliant'
        : missingEvents.length === 0
        ? 'partial'
        : 'non-compliant';

    const recommendations = this.generateRecommendations(
      reportType,
      missingEvents,
      gaps.length,
    );

    return {
      compliance_status: complianceStatus,
      total_audit_events: logs.length,
      required_events_count: required.length,
      covered_events_count: coveredCount,
      missing_events: missingEvents,
      gaps,
      recommendations,
    };
  }

  private generateRecommendations(
    reportType: string,
    missingEvents: string[],
    gapCount: number,
  ): string[] {
    const recommendations: string[] = [];

    if (missingEvents.length > 0) {
      recommendations.push(
        `Configure audit logging for missing events: ${missingEvents.join(', ')}`,
      );
    }

    if (gapCount > 0) {
      recommendations.push(
        `Investigate ${gapCount} time gap(s) in audit logs - possible system downtime or log rotation issues`,
      );
    }

    if (reportType === 'gdpr') {
      recommendations.push(
        'Ensure data access and deletion events are captured for all user data operations',
      );
      recommendations.push(
        'Verify consent logging includes timestamp and version of consent document',
      );
    }

    if (reportType === 'sox') {
      recommendations.push(
        'Implement real-time alerts for financial transaction modifications',
      );
      recommendations.push(
        'Verify segregation of duties - ensure admin actions are logged with justification',
      );
    }

    return recommendations;
  }

  // ============================================================
  // EVENT CORRELATION & ROOT CAUSE ANALYSIS
  // ============================================================

  async correlateEvents(
    organizationId: string,
    startTime: Date,
    endTime: Date,
    correlationId?: string,
  ): Promise<{
    events: AuditLog[];
    groups: Record<string, AuditLog[]>;
    timeline: Array<{ timestamp: Date; event: AuditLog }>;
    summary: {
      total_events: number;
      unique_users: number;
      unique_resources: number;
      action_distribution: Record<string, number>;
    };
  }> {
    const where: any = {
      organization_id: organizationId,
      created_at: Between(startTime, endTime),
    };

    const logs = await this.auditLogRepository.find({ where });

    // Group by action type
    const groups: Record<string, AuditLog[]> = {};
    const uniqueUsers = new Set<string>();
    const uniqueResources = new Set<string>();
    const actionDistribution: Record<string, number> = {};

    for (const log of logs) {
      const action = log.action;
      if (!groups[action]) groups[action] = [];
      groups[action].push(log);

      if (log.actor_user_id) uniqueUsers.add(log.actor_user_id);
      if (log.resource_type && log.resource_id) {
        uniqueResources.add(`${log.resource_type}:${log.resource_id}`);
      }

      actionDistribution[action] = (actionDistribution[action] || 0) + 1;
    }

    // Sort timeline
    const timeline = logs
      .sort((a, b) => a.created_at.getTime() - b.created_at.getTime())
      .map((event) => ({ timestamp: event.created_at, event }));

    return {
      events: logs,
      groups,
      timeline,
      summary: {
        total_events: logs.length,
        unique_users: uniqueUsers.size,
        unique_resources: uniqueResources.size,
        action_distribution: actionDistribution,
      },
    };
  }

  async findRootCause(
    organizationId: string,
    resourceType: string,
    resourceId: string,
    startTime: Date,
    endTime: Date,
  ): Promise<{
    rootCause: string | null;
    evidence: AuditLog[];
    timeline: AuditLog[];
  }> {
    const logs = await this.auditLogRepository.find({
      where: {
        organization_id: organizationId,
        resource_type: resourceType,
        resource_id: resourceId,
        created_at: Between(startTime, endTime),
      },
      order: { created_at: 'ASC' },
    });

    if (logs.length === 0) {
      return { rootCause: null, evidence: [], timeline: [] };
    }

    // Simple heuristic: look for permission changes, user creations, deletions
    let rootCause: string | null = null;
    let evidence: AuditLog[] = [];

    // Check for suspicious patterns
    const modificationBeforeAccess = logs.findIndex(
      (l) => l.action.includes('modify') || l.action.includes('delete'),
    );

    if (modificationBeforeAccess >= 0) {
      rootCause = 'Unexpected modification before access detected';
      evidence = logs.slice(0, Math.min(5, logs.length));
    }

    // Check for permission changes
    const permissionChanges = logs.filter(
      (l) =>
        l.action.includes('permission') ||
        l.action.includes('role') ||
        l.action.includes('assign'),
    );

    if (permissionChanges.length > 0) {
      rootCause = 'Permission changes detected - possible misconfiguration';
      evidence = permissionChanges;
    }

    return {
      rootCause,
      evidence,
      timeline: logs,
    };
  }

  // ============================================================
  // RETENTION & DATA PROTECTION POLICIES
  // ============================================================

  async applyRetentionPolicy(
    organizationId: string,
    policy: {
      eventType?: string;
      resourceType?: string;
      olderThanDays: number;
      retentionAction: 'archive' | 'delete' | 'mask';
    },
  ): Promise<{ processed: number; archived: number; deleted: number; masked: number }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - policy.olderThanDays);

    const where: any = {
      organization_id: organizationId,
      created_at: LessThan(cutoffDate),
    };

    if (policy.eventType) where.action = policy.eventType;
    if (policy.resourceType) where.resource_type = policy.resourceType;

    const logs = await this.auditLogRepository.find({ where });
    let processed = 0;
    let archived = 0;
    let deleted = 0;
    let masked = 0;

    if (policy.retentionAction === 'archive') {
      // Move to archive table (placeholder - would need archive table)
      processed = logs.length;
      archived = logs.length;
      await this.auditLogRepository.softDelete(logs.map((l) => l.id));
    } else if (policy.retentionAction === 'delete') {
      const result = await this.auditLogRepository.delete(where);
      processed = result.affected || 0;
      deleted = processed;
    } else if (policy.retentionAction === 'mask') {
      // Mask sensitive metadata
      for (const log of logs) {
        if (log.metadata && typeof log.metadata === 'object') {
          const maskedMetadata = { ...log.metadata };
          // Mask potential PII
          for (const key of Object.keys(maskedMetadata)) {
            if (
              key.toLowerCase().includes('email') ||
              key.toLowerCase().includes('phone') ||
              key.toLowerCase().includes('ssn') ||
              key.toLowerCase().includes('credit')
            ) {
              maskedMetadata[key] = '[MASKED]';
            }
          }
          log.metadata = maskedMetadata as any;
        }
        processed++;
      }
      await this.auditLogRepository.save(logs);
      masked = processed;
    }

    this.logger.log(
      `Retention policy processed ${processed} logs. ${archived} archived, ${deleted} deleted, ${masked} masked.`,
    );

    return { processed, archived, deleted, masked };
  }

  // ============================================================
  // TAMPER DETECTION & INTEGRITY MONITORING
  // ============================================================

  async detectTampering(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<{
    hasTampering: boolean;
    violations: Array<{
      type: 'duplicate_id' | 'timestamp_anomaly' | 'checksum_mismatch';
      details: any;
    }>;
  }> {
    const violations: any[] = [];

    // Check for duplicate IDs (shouldn't happen with UUIDs but check anyway)
    const logs = await this.auditLogRepository.find({
      where: {
        organization_id: organizationId,
        created_at: Between(startDate, endDate),
      },
      order: { id: 'ASC' },
    });

    const seenIds = new Set<string>();
    for (const log of logs) {
      if (seenIds.has(log.id)) {
        violations.push({
          type: 'duplicate_id',
          details: { id: log.id, action: log.action },
        });
      }
      seenIds.add(log.id);
    }

    // Check for timestamp anomalies (events out of order)
    let prevTimestamp: Date | null = null;
    for (const log of logs) {
      if (prevTimestamp && log.created_at < prevTimestamp) {
        violations.push({
          type: 'timestamp_anomaly',
          details: {
            log_id: log.id,
            expected_after: prevTimestamp,
            actual: log.created_at,
          },
        });
      }
      prevTimestamp = log.created_at;
    }

    return {
      hasTampering: violations.length > 0,
      violations,
    };
  }

  // ============================================================
  // EXPORT & REPORTING EXTENSIONS
  // ============================================================

  async findByOrganization(params: {
    organization_id: string;
    startDate?: Date;
    endDate?: Date;
    action?: string;
    resourceType?: string;
    limit?: number;
  }): Promise<AuditLog[]> {
    const where: any = { organization_id: params.organization_id };
    if (params.action) where.action = params.action;
    if (params.resourceType) where.resource_type = params.resourceType;
    if (params.startDate && params.endDate) {
      where.created_at = Between(params.startDate, params.endDate);
    } else if (params.startDate) {
      where.created_at = MoreThan(params.startDate);
    } else if (params.endDate) {
      where.created_at = LessThan(params.endDate);
    }

    return this.auditLogRepository.find({
      where,
      order: { created_at: 'DESC' },
      take: params.limit || 5000,
    });
  }

  async exportToJSON(
    params: {
      organization_id: string;
      startDate?: Date;
      endDate?: Date;
      action?: string;
      resourceType?: string;
    },
    options: { format: 'json' | 'jsonl'; includeMetadata?: boolean } = {
      format: 'json',
      includeMetadata: true,
    },
  ): Promise<{ filename: string; content: string; mime_type: string }> {
    const logs = await this.findByOrganization(params);

    const exportLogs = options.includeMetadata ? logs : logs.map((l) => ({
      id: l.id,
      organization_id: l.organization_id,
      actor_user_id: l.actor_user_id,
      action: l.action,
      resource_type: l.resource_type,
      resource_id: l.resource_id,
      created_at: l.created_at,
      ip_address: l.ip_address,
    }));

    const content =
      options.format === 'jsonl'
        ? exportLogs.map((l) => JSON.stringify(l)).join('\n')
        : JSON.stringify(exportLogs, null, 2);

    return {
      filename: `audit-export-${new Date().toISOString().split('T')[0]}.${options.format}`,
      content,
      mime_type: options.format === 'json' ? 'application/json' : 'application/x-jsonl',
    };
  }

  async generateAuditSummary(
    organizationId: string,
    daysBack: number = 30,
  ): Promise<{
    totalEvents: number;
    eventsByDay: Array<{ date: string; count: number }>;
    topActors: Array<{ userId: string; count: number }>;
    topResources: Array<{ resourceType: string; resourceId: string; count: number }>;
    actionCategories: Record<string, number>;
  }> {
    const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);

    const logs = await this.auditLogRepository.find({
      where: {
        organization_id: organizationId,
        created_at: MoreThan(since),
      },
    });

    const eventsByDay = new Map<string, number>();
    const actorCounts: Record<string, number> = {};
    const resourceCounts: Record<string, number> = {};
    const actionCategories: Record<string, number> = {};

    for (const log of logs) {
      // Daily counts
      const date = log.created_at.toISOString().split('T')[0];
      eventsByDay.set(date, (eventsByDay.get(date) || 0) + 1);

      // Actor counts
      if (log.actor_user_id) {
        actorCounts[log.actor_user_id] = (actorCounts[log.actor_user_id] || 0) + 1;
      }

      // Resource counts
      if (log.resource_type && log.resource_id) {
        const key = `${log.resource_type}:${log.resource_id}`;
        resourceCounts[key] = (resourceCounts[key] || 0) + 1;
      }

      // Action categories
      const category = log.action.split('.')[0];
      actionCategories[category] = (actionCategories[category] || 0) + 1;
    }

    const topActors = Object.entries(actorCounts)
      .map(([userId, count]) => ({ userId, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const topResources = Object.entries(resourceCounts)
      .map(([key, count]) => ({
        resourceType: key.split(':')[0],
        resourceId: key.split(':')[1],
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalEvents: logs.length,
      eventsByDay: Array.from(eventsByDay.entries())
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      topActors,
      topResources,
      actionCategories,
    };
  }

  // ============================================================
  // REAL-TIME ALERTS & NOTIFICATIONS
  // ============================================================

  async subscribeToAlerts(
    organizationId: string,
    userId: string,
    subscription: {
      actionPattern: string; // regex pattern
      resourceType?: string;
      severityThreshold?: 'low' | 'medium' | 'high' | 'critical';
      notificationChannel: 'email' | 'slack' | 'pagerduty' | 'webhook';
    },
  ): Promise<{ subscriptionId: string }> {
    // In a real implementation, this would store subscriptions in a database
    // For now, we'll return a simulated subscription ID
    const subscriptionId = `sub_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    this.logger.log(
      `User ${userId} subscribed to audit alerts: ${JSON.stringify(subscription)}`,
    );

    return { subscriptionId };
  }

  async listAlerts(
    organizationId: string,
    options: {
      action?: string;
      resourceType?: string;
      since?: Date;
      limit?: number;
    } = {},
  ): Promise<AuditLog[]> {
    const where: any = { organization_id: organizationId };

    if (options.action) where.action = options.action;
    if (options.resourceType) where.resource_type = options.resourceType;
    if (options.since) where.created_at = MoreThan(options.since);

    return this.auditLogRepository.find({
      where,
      order: { created_at: 'DESC' },
      take: options.limit || 100,
    });
  }
}