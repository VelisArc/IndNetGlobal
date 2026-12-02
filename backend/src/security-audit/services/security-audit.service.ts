import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { SecurityAuditLog } from '../entities/security-audit-log.entity';

@Injectable()
export class SecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(
    @InjectRepository(SecurityAuditLog)
    private readonly auditLogRepository: Repository<SecurityAuditLog>,
  ) {}

  async createSecurityEvent(
    organizationId: string | null,
    userId: string | null,
    eventType: string,
    severity: 'low' | 'medium' | 'high' | 'critical',
    description: string,
    options?: {
      details?: Record<string, any>;
      ipAddress?: string;
      userAgent?: string;
      sessionId?: string;
      requestId?: string;
      resourceType?: string;
      resourceId?: string;
      requiresInvestigation?: boolean;
    },
  ): Promise<SecurityAuditLog> {
    const event = this.auditLogRepository.create({
      organization_id: organizationId,
      user_id: userId,
      event_type: eventType,
      severity,
      description,
      details: options?.details,
      ip_address: options?.ipAddress,
      user_agent: options?.userAgent,
      session_id: options?.sessionId,
      request_id: options?.requestId,
      resource_type: options?.resourceType,
      resource_id: options?.resourceId,
      requires_investigation: options?.requiresInvestigation ?? false,
    });

    return await this.auditLogRepository.save(event);
  }

  async listSecurityEvents(
    organizationId: string,
    filters?: {
      severity?: 'low' | 'medium' | 'high' | 'critical';
      eventType?: string;
      status?: 'open' | 'investigating' | 'resolved' | 'escalated';
      userId?: string;
      dateFrom?: Date;
      dateTo?: Date;
    },
    paging?: { page: number; limit: number },
  ): Promise<{
    events: SecurityAuditLog[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const query = this.auditLogRepository
      .createQueryBuilder('audit_log')
      .where('audit_log.organization_id = :orgId', { orgId: organizationId });

    if (filters?.severity) {
      query.andWhere('audit_log.severity = :severity', { severity: filters.severity });
    }

    if (filters?.eventType) {
      query.andWhere('audit_log.event_type = :eventType', { eventType: filters.eventType });
    }

    if (filters?.status) {
      query.andWhere('audit_log.status = :status', { status: filters.status });
    }

    if (filters?.userId) {
      query.andWhere('audit_log.user_id = :userId', { userId: filters.userId });
    }

    if (filters?.dateFrom && filters?.dateTo) {
      query.andWhere(
        'audit_log.created_at BETWEEN :dateFrom AND :dateTo',
        { dateFrom: filters.dateFrom, dateTo: filters.dateTo },
      );
    } else if (filters?.dateFrom) {
      query.andWhere('audit_log.created_at >= :dateFrom', { dateFrom: filters.dateFrom });
    } else if (filters?.dateTo) {
      query.andWhere('audit_log.created_at <= :dateTo', { dateTo: filters.dateTo });
    }

    const page = paging?.page || 1;
    const limit = Math.min(paging?.limit || 50, 100);
    const skip = (page - 1) * limit;

    const [events, total] = await query
      .orderBy('audit_log.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      events,
      total,
      page,
      limit,
      totalPages: Math.max(Math.ceil(total / limit), 1),
    };
  }

  async getSecurityEvent(
    organizationId: string,
    eventId: string,
  ): Promise<SecurityAuditLog> {
    const event = await this.auditLogRepository.findOne({
      where: {
        id: eventId,
        organization_id: organizationId,
      },
    });

    if (!event) {
      throw new NotFoundException('Security event not found');
    }

    return event;
  }

  async updateSecurityEventStatus(
    organizationId: string,
    eventId: string,
    status: 'open' | 'investigating' | 'resolved' | 'escalated',
    resolvedBy: string,
    evidence?: Record<string, any>,
    notes?: string,
  ): Promise<SecurityAuditLog> {
    const event = await this.auditLogRepository.findOne({
      where: {
        id: eventId,
        organization_id: organizationId,
      },
    });

    if (!event) {
      throw new NotFoundException('Security event not found');
    }

    event.status = status;
    event.resolved_by = resolvedBy;
    event.resolved_at = new Date();
    event.evidence = evidence;
    event.details = {
      ...event.details,
      resolution_notes: notes,
      previous_status: 'open',
    };

    return await this.auditLogRepository.save(event);
  }

  async getSecuritySummary(
    organizationId: string,
    dateFrom?: Date,
    dateTo?: Date,
  ): Promise<{
    totalEvents: number;
    bySeverity: Record<string, number>;
    byType: Record<string, number>;
    openInvestigations: number;
    criticalEvents: number;
  }> {
    const query = this.auditLogRepository
      .createQueryBuilder('audit_log')
      .where('audit_log.organization_id = :orgId', { orgId: organizationId });

    if (dateFrom && dateTo) {
      query.andWhere(
        'audit_log.created_at BETWEEN :dateFrom AND :dateTo',
        { dateFrom, dateTo },
      );
    } else if (dateFrom) {
      query.andWhere('audit_log.created_at >= :dateFrom', { dateFrom });
    } else if (dateTo) {
      query.andWhere('audit_log.created_at <= :dateTo', { dateTo });
    }

    const events = await query.select('*').getMany();

    const bySeverity: Record<string, number> = {
      low: 0,
      medium: 0,
      high: 0,
      critical: 0,
    };

    const byType: Record<string, number> = {};
    let openInvestigations = 0;
    let criticalEvents = 0;

    for (const event of events) {
      bySeverity[event.severity] = (bySeverity[event.severity] || 0) + 1;
      byType[event.event_type] = (byType[event.event_type] || 0) + 1;
      if (event.status === 'open') {
        openInvestigations++;
      }
      if (event.severity === 'critical') {
        criticalEvents++;
      }
    }

    return {
      totalEvents: events.length,
      bySeverity,
      byType,
      openInvestigations,
      criticalEvents,
    };
  }

  async searchSecurityEvents(
    organizationId: string,
    searchTerm: string,
    paging?: { page: number; limit: number },
  ): Promise<{
    events: SecurityAuditLog[];
    total: number;
  }> {
    const query = this.auditLogRepository
      .createQueryBuilder('audit_log')
      .where('audit_log.organization_id = :orgId', { orgId: organizationId })
      .andWhere(
        'audit_log.event_type ILIKE :search OR audit_log.description ILIKE :search OR audit_log.ip_address ILIKE :search',
        { search: `%${searchTerm}%` },
      );

    const page = paging?.page || 1;
    const limit = Math.min(paging?.limit || 50, 100);
    const skip = (page - 1) * limit;

    const [events, total] = await query
      .orderBy('audit_log.created_at', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return { events, total };
  }

  async flagForInvestigation(
    organizationId: string,
    eventId: string,
    flagReason?: string,
  ): Promise<SecurityAuditLog> {
    const event = await this.auditLogRepository.findOne({
      where: {
        id: eventId,
        organization_id: organizationId,
      },
    });

    if (!event) {
      throw new NotFoundException('Security event not found');
    }

    event.requires_investigation = true;
    event.status = 'open';
    event.details = {
      ...event.details,
      flag_reason: flagReason,
      flagged_at: new Date().toISOString(),
    };

    return await this.auditLogRepository.save(event);
  }

  async deleteSecurityEvent(
    organizationId: string,
    eventId: string,
  ): Promise<void> {
    const result = await this.auditLogRepository
      .createQueryBuilder()
      .delete()
      .from(SecurityAuditLog)
      .where('id = :eventId', { eventId })
      .andWhere('organization_id = :orgId', { orgId: organizationId })
      .execute();

    if (result.affected === 0) {
      throw new NotFoundException('Security event not found');
    }
  }
}