import {
  Injectable,
  NotFoundException,
  BadRequestException,
  QueryFailedError,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import {
  MfaSetting,
  TrustedDevice,
  SecurityEvent,
  ApiSession,
  MfaStatus,
  TrustLevel,
  SecurityEventSeverity,
  ApiSessionStatus,
} from './entities';
import {
  SecurityEventEnhanced,
  SecurityAlertRule,
  ThreatIndicator,
  SecurityIncident,
  ComplianceAuditTrail,
} from './entities/security-event-enhanced.entity';

@Injectable()
export class SecurityCenterExpandedService {
  constructor(
    @InjectRepository(MfaSetting)
    private readonly mfaRepo: Repository<MfaSetting>,
    @InjectRepository(TrustedDevice)
    private readonly deviceRepo: Repository<TrustedDevice>,
    @InjectRepository(SecurityEvent)
    private readonly eventRepo: Repository<SecurityEvent>,
    @InjectRepository(ApiSession)
    private readonly sessionRepo: Repository<ApiSession>,
    @InjectRepository(SecurityEventEnhanced)
    private readonly enhancedEventRepo: Repository<SecurityEventEnhanced>,
    @InjectRepository(SecurityAlertRule)
    private readonly alertRuleRepo: Repository<SecurityAlertRule>,
    @InjectRepository(ThreatIndicator)
    private readonly threatIndicatorRepo: Repository<ThreatIndicator>,
    @InjectRepository(SecurityIncident)
    private readonly incidentRepo: Repository<SecurityIncident>,
    @InjectRepository(ComplianceAuditTrail)
    private readonly complianceRepo: Repository<ComplianceAuditTrail>,
  ) {}

  // ============================================================
  // ENHANCED SECURITY EVENTS
  // ============================================================

  async createEnhancedEvent(
    organizationId: string,
    userId: string | null,
    data: {
      event_type: string;
      severity: SecurityEventSeverity;
      description: string;
      metadata?: Record<string, any>;
      ip_address?: string;
      user_agent?: string;
      requires_attention?: boolean;
    },
  ): Promise<SecurityEventEnhanced> {
    const event = this.enhancedEventRepo.create({
      organization_id: organizationId,
      user_id: userId,
      event_type: data.event_type,
      severity: data.severity,
      description: data.description,
      metadata: data.metadata || {},
      ip_address: data.ip_address || null,
      user_agent: data.user_agent || null,
      requires_attention: data.requires_attention ?? false,
    });

    const saved = await this.enhancedEventRepo.save(event);

    // Check for alert rules
    await this.evaluateAlertRules(organizationId, saved.id);

    return saved;
  }

  async listEnhancedEvents(
    organizationId: string,
    options: {
      severity?: SecurityEventSeverity;
      is_resolved?: boolean;
      event_type?: string;
      search?: string;
      limit?: number;
      page?: number;
      ip_address?: string;
      correlation_id?: string;
    } = {},
  ): Promise<{
    events: SecurityEventEnhanced[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const qb = this.enhancedEventRepo
      .createQueryBuilder('event')
      .where('event.organization_id = :orgId', { orgId: organizationId });

    if (options.severity) {
      qb.andWhere('event.severity = :severity', { severity: options.severity });
    }
    if (options.is_resolved !== undefined) {
      qb.andWhere('event.is_resolved = :resolved', {
        resolved: options.is_resolved,
      });
    }
    if (options.event_type) {
      qb.andWhere('event.event_type = :eventType', {
        eventType: options.event_type,
      });
    }
    if (options.ip_address) {
      qb.andWhere('event.ip_address = :ip', { ip: options.ip_address });
    }
    if (options.correlation_id) {
      qb.andWhere('event.correlation_id = :corrId', {
        corrId: options.correlation_id,
      });
    }
    if (options.search) {
      const term = `%${options.search}%`;
      qb.andWhere(
        '(event.description LIKE :term OR event.event_type LIKE :term)',
        { term },
      );
    }

    const [events, total] = await qb
      .orderBy('event.created_at', 'DESC')
      .skip((options.page || 1 - 1) * (options.limit || 50))
      .take(options.limit || 50)
      .getManyAndCount();

    return {
      events,
      total,
      page: options.page || 1,
      limit: options.limit || 50,
      totalPages: Math.max(Math.ceil(total / (options.limit || 50)), 1),
    };
  }

  async resolveEvent(
    organizationId: string,
    eventId: string,
    resolvedBy: string,
    resolutionNotes?: string,
  ): Promise<void> {
    const event = await this.enhancedEventRepo.findOne({
      where: { id: eventId, organization_id: organizationId },
    });
    if (!event) throw new NotFoundException('Event not found');

    event.is_resolved = true;
    event.resolved_by = resolvedBy;
    event.resolved_at = new Date();
    event.resolution_notes = resolutionNotes || null;
    await this.enhancedEventRepo.save(event);
  }

  async escalateEvent(
    organizationId: string,
    eventId: string,
    escalatedBy: string,
  ): Promise<void> {
    const event = await this.enhancedEventRepo.findOne({
      where: { id: eventId, organization_id: organizationId },
    });
    if (!event) throw new NotFoundException('Event not found');

    event.is_escalated = true;
    event.escalated_by = escalatedBy;
    event.escalated_at = new Date();
    await this.enhancedEventRepo.save(event);
  }

  // ============================================================
  // ALERT RULES ENGINE
  // ============================================================

  async createAlertRule(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      event_type: string;
      severity_threshold: SecurityEventSeverity;
      condition?: string;
      notification_config?: Record<string, any>;
      is_active?: boolean;
    },
  ): Promise<SecurityAlertRule> {
    const rule = this.alertRuleRepo.create({
      organization_id: organizationId,
      name: data.name,
      description: data.description || '',
      event_type: data.event_type,
      severity_threshold: data.severity_threshold,
      condition: data.condition || null,
      notification_config: data.notification_config || {},
      is_active: data.is_active ?? true,
    });
    return this.alertRuleRepo.save(rule);
  }

  async listAlertRules(
    organizationId: string,
    options: { is_active?: boolean; search?: string } = {},
  ): Promise<SecurityAlertRule[]> {
    const qb = this.alertRuleRepo
      .createQueryBuilder('rule')
      .where('rule.organization_id = :orgId', { orgId: organizationId });

    if (options.is_active !== undefined) {
      qb.andWhere('rule.is_active = :active', { active: options.is_active });
    }
    if (options.search) {
      qb.andWhere('rule.name ILIKE :search', {
        search: `%${options.search}%`,
      });
    }

    return qb.orderBy('rule.created_at', 'DESC').getMany();
  }

  async updateAlertRule(
    organizationId: string,
    ruleId: string,
    updates: Partial<{
      name: string;
      description: string;
      event_type: string;
      severity_threshold: SecurityEventSeverity;
      condition: string;
      notification_config: Record<string, any>;
      is_active: boolean;
    }>,
  ): Promise<SecurityAlertRule> {
    const rule = await this.alertRuleRepo.findOne({
      where: { id: ruleId, organization_id: organizationId },
    });
    if (!rule) throw new NotFoundException('Alert rule not found');

    if (updates.name) rule.name = updates.name;
    if (updates.description) rule.description = updates.description;
    if (updates.event_type) rule.event_type = updates.event_type;
    if (updates.severity_threshold)
      rule.severity_threshold = updates.severity_threshold;
    if (updates.condition) rule.condition = updates.condition;
    if (updates.notification_config)
      rule.notification_config = updates.notification_config;
    if (updates.is_active !== undefined) rule.is_active = updates.is_active;

    return this.alertRuleRepo.save(rule);
  }

  async deleteAlertRule(
    organizationId: string,
    ruleId: string,
  ): Promise<void> {
    const result = await this.alertRuleRepo.delete({
      id: ruleId,
      organization_id: organizationId,
    });
    if (result.affected === 0) {
      throw new NotFoundException('Alert rule not found');
    }
  }

  private async evaluateAlertRules(
    organizationId: string,
    eventId: string,
  ): Promise<void> {
    const event = await this.enhancedEventRepo.findOne({
      where: { id: eventId },
    });
    if (!event) return;

    const rules = await this.alertRuleRepo.find({
      where: {
        organization_id: organizationId,
        is_active: true,
        event_type: event.event_type,
      },
    });

    for (const rule of rules) {
      const severityMap: Record<SecurityEventSeverity, number> = {
        low: 1,
        medium: 2,
        high: 3,
        critical: 4,
      };

      if (
        severityMap[event.severity] >= severityMap[rule.severity_threshold]
      ) {
        // Trigger alert - in production this would send notifications
        event.threat_intel = {
          alert_triggered: true,
          rule_id: rule.id,
          rule_name: rule.name,
          triggered_at: new Date(),
        };
        await this.enhancedEventRepo.save(event);
      }
    }
  }

  // ============================================================
  // THREAT INTELLIGENCE
  // ============================================================

  async addThreatIndicator(
    organizationId: string,
    data: {
      type: string;
      value: string;
      description?: string;
      metadata?: Record<string, any>;
      expires_at?: Date;
      added_by?: string;
    },
  ): Promise<ThreatIndicator> {
    const indicator = this.threatIndicatorRepo.create({
      organization_id: organizationId,
      type: data.type,
      value: data.value,
      description: data.description || null,
      metadata: data.metadata || {},
      expires_at: data.expires_at || null,
      added_by: data.added_by || null,
      is_active: true,
    });
    return this.threatIndicatorRepo.save(indicator);
  }

  async listThreatIndicators(
    organizationId: string,
    options: {
      type?: string;
      is_active?: boolean;
    } = {},
  ): Promise<ThreatIndicator[]> {
    const qb = this.threatIndicatorRepo
      .createQueryBuilder('indicator')
      .where('indicator.organization_id = :orgId', { orgId: organizationId });

    if (options.type) {
      qb.andWhere('indicator.type = :type', { type: options.type });
    }
    if (options.is_active !== undefined) {
      qb.andWhere('indicator.is_active = :active', {
        active: options.is_active,
      });
    }

    return qb.orderBy('indicator.created_at', 'DESC').getMany();
  }

  async checkThreatMatch(
    organizationId: string,
    ipAddress?: string,
    userAgent?: string,
    email?: string,
  ): Promise<{ matched: boolean; indicators: ThreatIndicator[] }> {
    const conditions: any = {
      organization_id: organizationId,
      is_active: true,
    };

    if (ipAddress) {
      conditions.value = In([ipAddress, ipAddress.split('.').reverse().join('.')]);
    }

    const indicators = await this.threatIndicatorRepo.find({
      where: conditions,
    });

    return {
      matched: indicators.length > 0,
      indicators,
    };
  }

  // ============================================================
  // SECURITY INCIDENTS MANAGEMENT
  // ============================================================

  async createIncident(
    organizationId: string,
    data: {
      title: string;
      description: string;
      priority?: 'low' | 'medium' | 'high' | 'critical';
      reported_by?: string;
      related_events?: string[];
    },
  ): Promise<SecurityIncident> {
    const incident = this.incidentRepo.create({
      organization_id: organizationId,
      title: data.title,
      description: data.description,
      priority: data.priority || 'medium',
      reported_by: data.reported_by || null,
      related_events: { event_ids: data.related_events || [] },
      status: 'open',
      started_at: new Date(),
    });
    return this.incidentRepo.save(incident);
  }

  async updateIncident(
    organizationId: string,
    incidentId: string,
    updates: Partial<{
      title: string;
      description: string;
      status: 'open' | 'in_progress' | 'resolved' | 'closed' | 'escalated';
      priority: 'low' | 'medium' | 'high' | 'critical';
      assigned_to: string;
      remediation_steps: Record<string, any>;
      impact_assessment: Record<string, any>;
    }>,
  ): Promise<SecurityIncident> {
    const incident = await this.incidentRepo.findOne({
      where: { id: incidentId, organization_id: organizationId },
    });
    if (!incident) throw new NotFoundException('Incident not found');

    Object.assign(incident, updates);

    if (updates.status === 'resolved') {
      incident.resolved_at = new Date();
    }
    if (updates.status === 'closed') {
      incident.closed_at = new Date();
    }

    return this.incidentRepo.save(incident);
  }

  async listIncidents(
    organizationId: string,
    options: {
      status?: 'open' | 'in_progress' | 'resolved' | 'closed' | 'escalated';
      priority?: 'low' | 'medium' | 'high' | 'critical';
      assigned_to?: string;
      limit?: number;
      page?: number;
    } = {},
  ): Promise<{
    incidents: SecurityIncident[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const qb = this.incidentRepo
      .createQueryBuilder('incident')
      .where('incident.organization_id = :orgId', { orgId: organizationId });

    if (options.status) {
      qb.andWhere('incident.status = :status', { status: options.status });
    }
    if (options.priority) {
      qb.andWhere('incident.priority = :priority', {
        priority: options.priority,
      });
    }
    if (options.assigned_to) {
      qb.andWhere('incident.assigned_to = :assignedTo', {
        assignedTo: options.assigned_to,
      });
    }

    const [incidents, total] = await qb
      .orderBy('incident.created_at', 'DESC')
      .skip((options.page || 1 - 1) * (options.limit || 25))
      .take(options.limit || 25)
      .getManyAndCount();

    return {
      incidents,
      total,
      page: options.page || 1,
      limit: options.limit || 25,
      totalPages: Math.max(Math.ceil(total / (options.limit || 25)), 1),
    };
  }

  // ============================================================
  // COMPLIANCE AUDITING
  // ============================================================

  async recordComplianceAudit(
    organizationId: string,
    data: {
      audit_type: string;
      related_entity_id: string;
      action_performed: string;
      performed_by?: string;
      audit_details?: Record<string, any>;
      compliance_standard: string;
      is_compliant?: boolean;
    },
  ): Promise<ComplianceAuditTrail> {
    const audit = this.complianceRepo.create({
      organization_id: organizationId,
      audit_type: data.audit_type,
      related_entity_id: data.related_entity_id,
      action_performed: data.action_performed,
      performed_by: data.performed_by || null,
      audit_details: data.audit_details || {},
      compliance_standard: data.compliance_standard,
      is_compliant: data.is_compliant ?? true,
    });
    return this.complianceRepo.save(audit);
  }

  async listComplianceAudits(
    organizationId: string,
    options: {
      audit_type?: string;
      compliance_standard?: string;
      is_compliant?: boolean;
      limit?: number;
    } = {},
  ): Promise<ComplianceAuditTrail[]> {
    const qb = this.complianceRepo
      .createQueryBuilder('audit')
      .where('audit.organization_id = :orgId', { orgId: organizationId });

    if (options.audit_type) {
      qb.andWhere('audit.audit_type = :type', { type: options.audit_type });
    }
    if (options.compliance_standard) {
      qb.andWhere('audit.compliance_standard = :standard', {
        standard: options.compliance_standard,
      });
    }
    if (options.is_compliant !== undefined) {
      qb.andWhere('audit.is_compliant = :compliant', {
        compliant: options.is_compliant,
      });
    }

    return qb
      .orderBy('audit.created_at', 'DESC')
      .take(options.limit || 100)
      .getMany();
  }

  async verifyCompliance(
    organizationId: string,
    auditId: string,
    verifiedBy: string,
    isCompliant: boolean,
  ): Promise<ComplianceAuditTrail> {
    const audit = await this.complianceRepo.findOne({
      where: { id: auditId, organization_id: organizationId },
    });
    if (!audit) throw new NotFoundException('Compliance audit not found');

    audit.is_compliant = isCompliant;
    audit.compliance_verified_at = new Date();
    audit.verified_by = verifiedBy;
    return this.complianceRepo.save(audit);
  }

  // ============================================================
  // SECURITY DASHBOARD & METRICS
  // ============================================================

  async getSecurityDashboardMetrics(
    organizationId: string,
    daysBack: number = 30,
  ): Promise<{
    total_events: number;
    events_by_severity: Record<string, number>;
    events_by_type: Record<string, number>;
    unresolved_high_critical: number;
    average_resolution_time_hours: number;
    top_ips_by_event_count: { ip: string; count: number }[];
    threat_hits: number;
    compliance_violations: number;
  }> {
    const since = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000);

    const allEvents = await this.enhancedEventRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(since, new Date()),
      },
    });

    const eventsBySeverity: Record<string, number> = {};
    const eventsByType: Record<string, number> = {};
    let unresolvedHighCritical = 0;

    for (const event of allEvents) {
      eventsBySeverity[event.severity] =
        (eventsBySeverity[event.severity] || 0) + 1;
      eventsByType[event.event_type] =
        (eventsByType[event.event_type] || 0) + 1;

      if (!event.is_resolved && ['high', 'critical'].includes(event.severity)) {
        unresolvedHighCritical++;
      }
    }

    // Get IP stats
    const ipCounts: Record<string, number> = {};
    for (const event of allEvents) {
      if (event.ip_address) {
        ipCounts[event.ip_address] = (ipCounts[event.ip_address] || 0) + 1;
      }
    }

    const topIps = Object.entries(ipCounts)
      .map(([ip, count]) => ({ ip, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const threatHits = allEvents.filter(
      (e) => e.threat_intel?.alert_triggered,
    ).length;

    const complianceViolations = await this.complianceRepo.count({
      where: {
        organization_id: organizationId,
        is_compliant: false,
        created_at: Between(since, new Date()),
      },
    });

    return {
      total_events: allEvents.length,
      events_by_severity: eventsBySeverity,
      events_by_type: eventsByType,
      unresolved_high_critical: unresolvedHighCritical,
      average_resolution_time_hours: 0, // Calculate from resolved events
      top_ips_by_event_count: topIps,
      threat_hits: threatHits,
      compliance_violations: complianceViolations,
    };
  }

  // ============================================================
  // BULK OPERATIONS
  // ============================================================

  async bulkCreateSecurityEvents(
    organizationId: string,
    userId: string | null,
    events: Array<{
      event_type: string;
      severity: SecurityEventSeverity;
      description: string;
      metadata?: Record<string, any>;
      ip_address?: string;
      user_agent?: string;
    }>,
  ): Promise<{ created: number; errors: string[] }> {
    const created: number[] = [];
    const errors: string[] = [];

    await this.enhancedEventRepo.manager.transaction(async (manager) => {
      for (const event of events) {
        try {
          const saved = await manager.save(
            this.enhancedEventRepo.create({
              organization_id: organizationId,
              user_id: userId,
              ...event,
            }),
          );
          created.push(saved.id);
        } catch (error) {
          errors.push(`Event "${event.event_type}": ${error.message}`);
        }
      }
    });

    return { created: created.length, errors };
  }

  async bulkImportThreatIndicators(
    organizationId: string,
    indicators: Array<{
      type: string;
      value: string;
      description?: string;
    }>,
    addedBy: string,
  ): Promise<{ imported: number; skipped: number; errors: string[] }> {
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const indicator of indicators) {
      try {
        // Check for duplicates
        const existing = await this.threatIndicatorRepo.findOne({
          where: {
            organization_id: organizationId,
            value: indicator.value,
          },
        });

        if (existing) {
          skipped++;
          continue;
        }

        await this.threatIndicatorRepo.save(
          this.threatIndicatorRepo.create({
            organization_id: organizationId,
            ...indicator,
            added_by: addedBy,
            is_active: true,
          }),
        );
        imported++;
      } catch (error) {
        errors.push(`Indicator "${indicator.value}": ${error.message}`);
      }
    }

    return { imported, skipped, errors };
  }
}