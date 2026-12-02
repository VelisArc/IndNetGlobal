import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { SecurityAuditLog } from './entities/security-audit-log.entity';

@Injectable()
export class SecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(
    @InjectRepository(SecurityAuditLog)
    private readonly auditLogRepository: Repository<SecurityAuditLog>,
  ) {}

  async logSecurityEvent(
    organizationId: string,
    event: {
      eventType: string;
      severity: 'low' | 'medium' | 'high' | 'critical';
      actorUserId?: string;
      actorIp?: string;
      resourceType?: string;
      resourceId?: string;
      description: string;
      metadata?: Record<string, any>;
    },
  ): Promise<SecurityAuditLog> {
    const log = this.auditLogRepository.create({
      organization_id: organizationId,
      event_type: event.eventType,
      severity: event.severity,
      actor_user_id: event.actorUserId,
      actor_ip: event.actorIp,
      resource_type: event.resourceType,
      resource_id: event.resourceId,
      description: event.description,
      metadata: event.metadata,
      created_at: new Date(),
    });

    const saved = await this.auditLogRepository.save(log);
    this.logger.log(`Security event logged: ${event.eventType}`);
    return saved;
  }

  async querySecurityEvents(
    organizationId: string,
    options: {
      eventType?: string[];
      severity?: ('low' | 'medium' | 'high' | 'critical')[];
      resourceType?: string;
      startDate?: Date;
      endDate?: Date;
      limit?: number;
    } = {},
  ): Promise<{ events: SecurityAuditLog[]; total: number }> {
    const qb = this.auditLogRepository
      .createQueryBuilder('audit')
      .where('audit.organization_id = :orgId', { orgId: organizationId });

    if (options.eventType && options.eventType.length > 0) {
      qb.andWhere('audit.event_type IN (:...eventTypes)', {
        eventTypes: options.eventType,
      });
    }

    if (options.severity && options.severity.length > 0) {
      qb.andWhere('audit.severity IN (:...severities)', {
        severities: options.severity,
      });
    }

    if (options.resourceType) {
      qb.andWhere('audit.resource_type = :resourceType', {
        resourceType: options.resourceType,
      });
    }

    if (options.startDate) {
      qb.andWhere('audit.created_at >= :startDate', { startDate: options.startDate });
    }

    if (options.endDate) {
      qb.andWhere('audit.created_at <= :endDate', { endDate: options.endDate });
    }

    const [events, total] = await qb
      .orderBy('audit.created_at', 'DESC')
      .limit(options.limit || 100)
      .getManyAndCount();

    return { events, total };
  }

  async getSecurityMetrics(
    organizationId: string,
    daysBack = 30,
  ): Promise<{
    totalEvents: number;
    eventsBySeverity: Record<string, number>;
    eventsByType: Record<string, number>;
    timeline: Array<{ date: string; count: number }>;
  }> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysBack);

    const events = await this.auditLogRepository.find({
      where: {
        organization_id: organizationId,
        created_at: In([cutoffDate]),
      },
    });

    const eventsBySeverity: Record<string, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };

    const eventsByType: Record<string, number> = {};
    const timelineMap = new Map<string, number>();

    for (const event of events) {
      eventsBySeverity[event.severity] = (eventsBySeverity[event.severity] || 0) + 1;
      eventsByType[event.event_type] = (eventsByType[event.event_type] || 0) + 1;

      const dateKey = event.created_at.toISOString().split('T')[0];
      timelineMap.set(dateKey, (timelineMap.get(dateKey) || 0) + 1);
    }

    const timeline = Array.from(timelineMap.entries())
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date));

    return {
      totalEvents: events.length,
      eventsBySeverity,
      eventsByType,
      timeline,
    };
  }

  async exportAuditLog(
    organizationId: string,
    options: {
      format?: 'json' | 'csv' | 'pdf';
      startDate?: Date;
      endDate?: Date;
    } = {},
  ): Promise<Buffer | string> {
    const events = await this.querySecurityEvents(organizationId, {
      startDate: options.startDate,
      endDate: options.endDate,
      limit: 10000,
    });

    if (options.format === 'csv') {
      const headers = [
        'id',
        'event_type',
        'severity',
        'actor_user_id',
        'actor_ip',
        'resource_type',
        'resource_id',
        'description',
        'metadata',
        'created_at',
      ];
      const rows = events.events.map((e) =>
        [
          e.id,
          e.event_type,
          e.severity,
          e.actor_user_id || '',
          e.actor_ip || '',
          e.resource_type || '',
          e.resource_id || '',
          `"${e.description.replace(/"/g, '""')}"`,
          JSON.stringify(e.metadata || {}),
          e.created_at.toISOString(),
        ].join(','),
      );
      return [headers.join(','), ...rows].join('\n');
    }

    if (options.format === 'json') {
      return JSON.stringify(events.events, null, 2);
    }

    return JSON.stringify(events.events, null, 2);
  }
}