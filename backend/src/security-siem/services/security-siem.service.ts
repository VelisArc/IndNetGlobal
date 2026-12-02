import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual, LessThanOrEqual, Not, Raw, ILike } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import * as crypto from 'crypto';

import {
  SecurityEventEntity,
  AlertEntity,
  AlertNoteEntity,
  AlertTimelineEntity,
  RuleEntity,
  RuleExecutionEntity,
  CaseEntity,
  CaseActivityEntity,
  CaseEvidenceEntity,
  ThreatIntelEntity,
  AssetEntity,
  VulnerabilityEntity,
  ComplianceFrameworkEntity,
  ComplianceControlEntity,
  IncidentEntity,
  IncidentTimelineEntity,
  SecurityEventType,
  EventSeverity,
  EventStatus,
  AlertType,
  AlertStatus,
  RuleType,
  RuleStatus,
  CaseStatus,
  CasePriority,
  ThreatIntelType,
  ThreatIntelSource,
  AssetType,
  AssetCriticality,
  VulnerabilitySeverity,
  VulnerabilityStatus,
  ControlStatus,
  IncidentStatus,
  EvidenceType,
} from '../entities/security-siem.entity';

import { AuthService } from '../../auth/services/auth.service';
import { NotificationsService } from '../../notifications/notifications.service';

@Injectable()
export class SecuritySiemService {
  private readonly logger = new Logger(SecuritySiemService.name);

  constructor(
    @InjectRepository(SecurityEventEntity)
    private readonly eventRepository: Repository<SecurityEventEntity>,

    @InjectRepository(AlertEntity)
    private readonly alertRepository: Repository<AlertEntity>,

    @InjectRepository(AlertNoteEntity)
    private readonly alertNoteRepository: Repository<AlertNoteEntity>,

    @InjectRepository(AlertTimelineEntity)
    private readonly alertTimelineRepository: Repository<AlertTimelineEntity>,

    @InjectRepository(RuleEntity)
    private readonly ruleRepository: Repository<RuleEntity>,

    @InjectRepository(RuleExecutionEntity)
    private readonly ruleExecutionRepository: Repository<RuleExecutionEntity>,

    @InjectRepository(CaseEntity)
    private readonly caseRepository: Repository<CaseEntity>,

    @InjectRepository(CaseActivityEntity)
    private readonly caseActivityRepository: Repository<CaseActivityEntity>,

    @InjectRepository(CaseEvidenceEntity)
    private readonly caseEvidenceRepository: Repository<CaseEvidenceEntity>,

    @InjectRepository(ThreatIntelEntity)
    private readonly threatIntelRepository: Repository<ThreatIntelEntity>,

    @InjectRepository(AssetEntity)
    private readonly assetRepository: Repository<AssetEntity>,

    @InjectRepository(VulnerabilityEntity)
    private readonly vulnerabilityRepository: Repository<VulnerabilityEntity>,

    @InjectRepository(ComplianceFrameworkEntity)
    private readonly frameworkRepository: Repository<ComplianceFrameworkEntity>,

    @InjectRepository(ComplianceControlEntity)
    private readonly controlRepository: Repository<ComplianceControlEntity>,

    @InjectRepository(IncidentEntity)
    private readonly incidentRepository: Repository<IncidentEntity>,

    @InjectRepository(IncidentTimelineEntity)
    private readonly incidentTimelineRepository: Repository<IncidentTimelineEntity>,

    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly authService: AuthService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== EVENT INGESTION ====================

  async ingestEvent(
    organizationId: string,
    data: {
      eventType: SecurityEventType;
      severity?: EventSeverity;
      timestamp: Date;
      userId?: string;
      sessionId?: string;
      sourceIp?: string;
      destinationIp?: string;
      userAgent?: string;
      resourceId?: string;
      resourceType?: string;
      action?: string;
      metadata?: Record<string, any>;
      rawEvent?: Record<string, any>;
    },
  ): Promise<SecurityEventEntity> {
    if (!data.timestamp) {
      throw new BadRequestException('An event timestamp is required');
    }
    if (!data.eventType || !Object.values(SecurityEventType).includes(data.eventType)) {
      throw new BadRequestException(
        `Unknown event type "${data.eventType}". Expected one of: ${Object.values(SecurityEventType).join(', ')}`,
      );
    }
    if (data.severity && !Object.values(EventSeverity).includes(data.severity)) {
      throw new BadRequestException(
        `Unknown severity "${data.severity}". Expected one of: ${Object.values(EventSeverity).join(', ')}`,
      );
    }

    // Calculate risk score based on event type and context
    const riskScore = this.calculateRiskScore(data);

    const event = this.eventRepository.create({
      ...data,
      organizationId,
      severity: data.severity || EventSeverity.INFO,
      status: EventStatus.NEW,
      riskScore,
    });

    const saved = await this.eventRepository.save(event);

    // Emit event for real-time processing
    this.eventEmitter.emit('siem.event.ingested', {
      eventId: saved.id,
      organizationId,
      eventType: data.eventType,
      severity: data.severity,
      riskScore,
    });

    // Check rules for alerting
    await this.evaluateRules(saved);

    // Check threat intelligence
    await this.checkThreatIntel(saved);

    return saved;
  }

  async ingestEventsBatch(
    organizationId: string,
    events: Array<{
      eventType: SecurityEventType;
      severity?: EventSeverity;
      timestamp: Date;
      userId?: string;
      sessionId?: string;
      sourceIp?: string;
      destinationIp?: string;
      userAgent?: string;
      resourceId?: string;
      resourceType?: string;
      action?: string;
      metadata?: Record<string, any>;
      rawEvent?: Record<string, any>;
    }>,
  ): Promise<{ inserted: number; errors: string[] }> {
    const errors: string[] = [];
    let inserted = 0;

    const batchSize = 1000;
    for (let i = 0; i < events.length; i += batchSize) {
      const batch = events.slice(i, i + batchSize);
      const entities = batch.map(e => this.eventRepository.create({
        ...e,
        organizationId,
        severity: e.severity || EventSeverity.INFO,
        status: EventStatus.NEW,
        riskScore: this.calculateRiskScore(e),
      }));

      try {
        await this.eventRepository.insert(entities);
        inserted += entities.length;
      } catch (error) {
        errors.push(`Batch insert failed: ${error.message}`);
      }
    }

    return { inserted, errors };
  }

  private calculateRiskScore(data: any): number {
    let score = 0;

    // Base score by event type
    // Partial on purpose: benign event types (login success, API key reads,
    // backups) intentionally fall through to the default score below instead
    // of being assigned an arbitrary threat weight.
    const eventTypeScores: Partial<Record<SecurityEventType, number>> = {
      [SecurityEventType.LOGIN_FAILURE]: 20,
      [SecurityEventType.BRUTE_FORCE_ATTEMPT]: 80,
      [SecurityEventType.ANOMALOUS_LOCATION]: 50,
      [SecurityEventType.ANOMALOUS_DEVICE]: 40,
      [SecurityEventType.PRIVILEGE_ESCALATION]: 90,
      [SecurityEventType.UNAUTHORIZED_ACCESS]: 85,
      [SecurityEventType.MALWARE_DETECTED]: 95,
      [SecurityEventType.PHISHING_ATTEMPT]: 75,
      [SecurityEventType.DATA_EXFILTRATION]: 100,
      [SecurityEventType.INSIDER_THREAT]: 90,
      [SecurityEventType.COMPLIANCE_VIOLATION]: 60,
      [SecurityEventType.VULNERABILITY_DETECTED]: 70,
      [SecurityEventType.SUSPICIOUS_ACTIVITY]: 55,
      [SecurityEventType.ACCOUNT_LOCKED]: 30,
      [SecurityEventType.PERMISSION_CHANGE]: 25,
      [SecurityEventType.DATA_EXPORT]: 35,
      [SecurityEventType.DATA_DELETION]: 45,
    };

    score = eventTypeScores[data.eventType] || 10;

    // Adjust based on severity
    const severityMultiplier: Record<EventSeverity, number> = {
      [EventSeverity.INFO]: 0.5,
      [EventSeverity.LOW]: 0.7,
      [EventSeverity.MEDIUM]: 1.0,
      [EventSeverity.HIGH]: 1.5,
      [EventSeverity.CRITICAL]: 2.0,
    };

    score *= severityMultiplier[data.severity || EventSeverity.INFO];

    // Adjust based on metadata
    if (data.metadata?.failedAttempts > 5) score += 20;
    if (data.metadata?.isAdmin) score += 15;
    if (data.metadata?.isPrivileged) score += 10;
    if (data.sourceIp && this.isKnownMaliciousIp(data.sourceIp)) score += 30;

    return Math.min(100, Math.max(0, Math.round(score)));
  }

  private isKnownMaliciousIp(ip: string): boolean {
    // This would check against threat intelligence
    return false;
  }

  async getEvent(id: string, organizationId: string): Promise<SecurityEventEntity> {
    const event = await this.eventRepository.findOne({
      where: { id, organizationId },
      relations: ['alerts'],
    });

    if (!event) {
      throw new NotFoundException(`Event ${id} not found`);
    }

    return event;
  }

  async getEvents(
    organizationId: string,
    options: {
      eventType?: SecurityEventType;
      severity?: EventSeverity;
      status?: EventStatus;
      userId?: string;
      sourceIp?: string;
      startDate?: Date;
      endDate?: Date;
      minRiskScore?: number;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: SecurityEventEntity[]; total: number }> {
    const { eventType, severity, status, userId, sourceIp, startDate, endDate, minRiskScore, page = 1, limit = 50 } = options;

    const qb = this.eventRepository.createQueryBuilder('event')
      .where('event.organizationId = :organizationId', { organizationId });

    if (eventType) qb.andWhere('event.eventType = :eventType', { eventType });
    if (severity) qb.andWhere('event.severity = :severity', { severity });
    if (status) qb.andWhere('event.status = :status', { status });
    if (userId) qb.andWhere('event.userId = :userId', { userId });
    if (sourceIp) qb.andWhere('event.sourceIp = :sourceIp', { sourceIp });
    if (startDate) qb.andWhere('event.timestamp >= :startDate', { startDate });
    if (endDate) qb.andWhere('event.timestamp <= :endDate', { endDate });
    if (minRiskScore !== undefined) qb.andWhere('event.riskScore >= :minRiskScore', { minRiskScore });

    qb.orderBy('event.timestamp', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  async updateEventStatus(
    id: string,
    organizationId: string,
    status: EventStatus,
    userId: string,
    notes?: string,
  ): Promise<SecurityEventEntity> {
    const event = await this.getEvent(id, organizationId);

    event.status = status;
    // `EventStatus` has no ACKNOWLEDGED member: acknowledging a SIEM event
    // moves it into IN_PROGRESS (or INVESTIGATING), which both stamp the
    // acknowledgement timestamp here.
    if (status === EventStatus.IN_PROGRESS || status === EventStatus.INVESTIGATING) {
      event.acknowledgedAt = new Date();
      event.acknowledgedById = userId;
    }
    if (status === EventStatus.RESOLVED || status === EventStatus.CLOSED) {
      event.resolvedAt = new Date();
      event.resolvedById = userId;
      event.resolutionNotes = notes;
    }

    return this.eventRepository.save(event);
  }

  // ==================== ALERT MANAGEMENT ====================

  async createAlert(
    organizationId: string,
    data: {
      eventId: string;
      ruleId?: string;
      alertType: AlertType;
      severity: EventSeverity;
      title: string;
      description?: string;
      context?: Record<string, any>;
      riskScore?: number;
    },
  ): Promise<AlertEntity> {
    const event = await this.eventRepository.findOne({
      where: { id: data.eventId, organizationId },
    });

    if (!event) {
      throw new NotFoundException(`Event ${data.eventId} not found`);
    }

    // Check if alert already exists for this event
    const existingAlert = await this.alertRepository.findOne({
      where: { eventId: data.eventId, organizationId, status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED, AlertStatus.INVESTIGATING]) },
    });

    if (existingAlert) {
      // Update existing alert
      existingAlert.eventCount += 1;
      existingAlert.lastEventAt = new Date();
      existingAlert.riskScore = Math.max(existingAlert.riskScore, data.riskScore || 0);
      return this.alertRepository.save(existingAlert);
    }

    const alert = this.alertRepository.create({
      ...data,
      organizationId,
      status: AlertStatus.OPEN,
      riskScore: data.riskScore || 0,
      eventCount: 1,
      firstEventAt: new Date(),
      lastEventAt: new Date(),
    });

    const saved = await this.alertRepository.save(alert);

    // Add timeline entry
    await this.addAlertTimeline(saved.id, organizationId, 'alert_created', 'Alert created', { alertId: saved.id });

    // Emit event
    this.eventEmitter.emit('siem.alert.created', {
      alertId: saved.id,
      organizationId,
      severity: data.severity,
    });

    // Send notifications
    await this.sendAlertNotifications(saved);

    return saved;
  }

  async getAlert(id: string, organizationId: string): Promise<AlertEntity> {
    const alert = await this.alertRepository.findOne({
      where: { id, organizationId },
      relations: ['event', 'notes', 'timeline'],
    });

    if (!alert) {
      throw new NotFoundException(`Alert ${id} not found`);
    }

    return alert;
  }

  async getAlerts(
    organizationId: string,
    options: {
      alertType?: AlertType;
      status?: AlertStatus;
      severity?: EventSeverity;
      ruleId?: string;
      assignedToId?: string;
      startDate?: Date;
      endDate?: Date;
      minRiskScore?: number;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: AlertEntity[]; total: number }> {
    const { alertType, status, severity, ruleId, assignedToId, startDate, endDate, minRiskScore, page = 1, limit = 50 } = options;

    const qb = this.alertRepository.createQueryBuilder('alert')
      .where('alert.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('alert.event', 'event');

    if (alertType) qb.andWhere('alert.alertType = :alertType', { alertType });
    if (status) qb.andWhere('alert.status = :status', { status });
    if (severity) qb.andWhere('alert.severity = :severity', { severity });
    if (ruleId) qb.andWhere('alert.ruleId = :ruleId', { ruleId });
    if (assignedToId) qb.andWhere('alert.assignedToId = :assignedToId', { assignedToId });
    if (startDate) qb.andWhere('alert.createdAt >= :startDate', { startDate });
    if (endDate) qb.andWhere('alert.createdAt <= :endDate', { endDate });
    if (minRiskScore !== undefined) qb.andWhere('alert.riskScore >= :minRiskScore', { minRiskScore });

    qb.orderBy('alert.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  async updateAlertStatus(
    id: string,
    organizationId: string,
    status: AlertStatus,
    userId: string,
    notes?: string,
  ): Promise<AlertEntity> {
    const alert = await this.getAlert(id, organizationId);

    const previousStatus = alert.status;
    alert.status = status;

    if (status === AlertStatus.ACKNOWLEDGED) {
      alert.acknowledgedAt = new Date();
      alert.acknowledgedById = userId;
    }
    if (status === AlertStatus.RESOLVED || status === AlertStatus.CLOSED) {
      alert.resolvedAt = new Date();
      alert.resolvedById = userId;
      alert.resolutionNotes = notes;
    }

    await this.alertRepository.save(alert);

    // Add timeline entry
    await this.addAlertTimeline(id, organizationId, `status_changed_${status}`, `Status changed from ${previousStatus} to ${status}`, { previousStatus, newStatus: status }, userId);

    return alert;
  }

  async addAlertNote(
    alertId: string,
    organizationId: string,
    userId: string,
    note: string,
    isInternal: boolean = false,
  ): Promise<AlertNoteEntity> {
    const alert = await this.getAlert(alertId, organizationId);

    const alertNote = this.alertNoteRepository.create({
      alertId,
      organizationId,
      userId,
      note,
      isInternal,
    });

    const saved = await this.alertNoteRepository.save(alertNote);

    // Add timeline entry
    await this.addAlertTimeline(alertId, organizationId, 'note_added', 'Note added', { noteId: saved.id }, userId);

    return saved;
  }

  private async addAlertTimeline(
    alertId: string,
    organizationId: string,
    action: string,
    details: string,
    metadata?: Record<string, any>,
    userId?: string,
  ): Promise<AlertTimelineEntity> {
    const timeline = this.alertTimelineRepository.create({
      alertId,
      organizationId,
      userId: userId || 'system',
      action,
      details,
      metadata,
      timestamp: new Date(),
    });

    return this.alertTimelineRepository.save(timeline);
  }

  private async sendAlertNotifications(alert: AlertEntity): Promise<void> {
    // This would integrate with the notifications service
    this.logger.log(`Sending alert notifications for alert ${alert.id}`);
  }

  // ==================== RULE MANAGEMENT ====================

  async createRule(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      ruleType: RuleType;
      severity: EventSeverity;
      condition: Record<string, any>;
      actions?: Record<string, any>;
      thresholds?: Record<string, any>;
      schedule?: Record<string, any>;
    },
    userId: string,
  ): Promise<RuleEntity> {
    const rule = this.ruleRepository.create({
      ...data,
      organizationId,
      status: RuleStatus.ACTIVE,
      triggerCount: 0,
      createdById: userId,
    });

    const saved = await this.ruleRepository.save(rule);

    this.eventEmitter.emit('siem.rule.created', {
      ruleId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getRule(id: string, organizationId: string): Promise<RuleEntity> {
    const rule = await this.ruleRepository.findOne({
      where: { id, organizationId },
      relations: ['executions'],
    });

    if (!rule) {
      throw new NotFoundException(`Rule ${id} not found`);
    }

    return rule;
  }

  async getRules(organizationId: string, status?: RuleStatus, ruleType?: RuleType): Promise<RuleEntity[]> {
    const qb = this.ruleRepository.createQueryBuilder('rule')
      .where('rule.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('rule.status = :status', { status });
    if (ruleType) qb.andWhere('rule.ruleType = :ruleType', { ruleType });

    return qb.orderBy('rule.createdAt', 'DESC').getMany();
  }

  async updateRule(
    id: string,
    organizationId: string,
    data: Partial<RuleEntity>,
    userId: string,
  ): Promise<RuleEntity> {
    const rule = await this.getRule(id, organizationId);
    Object.assign(rule, data);
    return this.ruleRepository.save(rule);
  }

  async deleteRule(id: string, organizationId: string, userId: string): Promise<void> {
    const rule = await this.getRule(id, organizationId);
    await this.ruleRepository.remove(rule);

    this.eventEmitter.emit('siem.rule.deleted', {
      ruleId: id,
      organizationId,
      userId,
    });
  }

  async evaluateRules(event: SecurityEventEntity): Promise<void> {
    const rules = await this.ruleRepository.find({
      where: { organizationId: event.organizationId, status: RuleStatus.ACTIVE },
    });

    for (const rule of rules) {
      try {
        const matched = await this.evaluateRule(rule, event);
        if (matched) {
          await this.executeRuleActions(rule, event);
        }
      } catch (error) {
        this.logger.error(`Rule evaluation failed for rule ${rule.id}: ${error.message}`);
      }
    }
  }

  private async evaluateRule(rule: RuleEntity, event: SecurityEventEntity): Promise<boolean> {
    const condition = rule.condition;

    switch (rule.ruleType) {
      case RuleType.THRESHOLD:
        return this.evaluateThresholdCondition(condition, event);

      case RuleType.FREQUENCY:
        return await this.evaluateFrequencyCondition(condition, event);

      case RuleType.SEQUENCE:
        return await this.evaluateSequenceCondition(condition, event);

      case RuleType.CORRELATION:
        return await this.evaluateCorrelationCondition(condition, event);

      case RuleType.ANOMALY:
        return await this.evaluateAnomalyCondition(condition, event);

      default:
        return false;
    }
  }

  private evaluateThresholdCondition(condition: any, event: SecurityEventEntity): boolean {
    const field = condition.field;
    const operator = condition.operator;
    const value = condition.value;

    const eventValue = this.getNestedValue(event, field);
    if (eventValue === undefined) return false;

    switch (operator) {
      case '>': return eventValue > value;
      case '>=': return eventValue >= value;
      case '<': return eventValue < value;
      case '<=': return eventValue <= value;
      case '==': return eventValue === value;
      case '!=': return eventValue !== value;
      case 'contains': return String(eventValue).includes(String(value));
      case 'matches': return new RegExp(value).test(String(eventValue));
      default: return false;
    }
  }

  private async evaluateFrequencyCondition(condition: any, event: SecurityEventEntity): Promise<boolean> {
    const windowMinutes = condition.windowMinutes || 5;
    const threshold = condition.threshold || 1;
    const eventType = condition.eventType || event.eventType;

    const startDate = new Date(Date.now() - windowMinutes * 60 * 1000);

    const count = await this.eventRepository.count({
      where: {
        organizationId: event.organizationId,
        eventType,
        timestamp: MoreThanOrEqual(startDate),
      },
    });

    return count >= threshold;
  }

  private async evaluateSequenceCondition(condition: any, event: SecurityEventEntity): Promise<boolean> {
    // This would check for a sequence of events
    return false;
  }

  private async evaluateCorrelationCondition(condition: any, event: SecurityEventEntity): Promise<boolean> {
    // This would check for correlated events
    return false;
  }

  private async evaluateAnomalyCondition(condition: any, event: SecurityEventEntity): Promise<boolean> {
    // This would use ML-based anomaly detection
    return false;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => current?.[key], obj);
  }

  private async executeRuleActions(rule: RuleEntity, event: SecurityEventEntity): Promise<void> {
    rule.triggerCount += 1;
    rule.lastTriggeredAt = new Date();
    await this.ruleRepository.save(rule);

    // Create alert
    await this.createAlert(event.organizationId, {
      eventId: event.id,
      ruleId: rule.id,
      alertType: AlertType.RULE_BASED,
      severity: rule.severity,
      title: `Rule triggered: ${rule.name}`,
      description: `Rule ${rule.name} matched event ${event.id}`,
      context: { ruleId: rule.id, eventId: event.id },
      riskScore: event.riskScore,
    });

    // Execute custom actions
    if (rule.actions) {
      // This would execute custom actions
    }

    // Record execution
    const execution = this.ruleExecutionRepository.create({
      ruleId: rule.id,
      organizationId: event.organizationId,
      matchedEvents: [event],
      result: { triggered: true },
      executionTimeMs: 0,
      executedAt: new Date(),
    });
    await this.ruleExecutionRepository.save(execution);
  }

  // ==================== THREAT INTELLIGENCE ====================

  async addThreatIntel(
    organizationId: string,
    data: {
      type: ThreatIntelType;
      source: ThreatIntelSource;
      value: string;
      context?: Record<string, any>;
      tags?: string[];
      severity?: EventSeverity;
      confidence?: number;
      expiresAt?: Date;
      sourceUrl?: string;
      referenceId?: string;
    },
  ): Promise<ThreatIntelEntity> {
    const intel = this.threatIntelRepository.create({
      ...data,
      organizationId,
      severity: data.severity || EventSeverity.MEDIUM,
      isActive: true,
    });

    return this.threatIntelRepository.save(intel);
  }

  async getThreatIntel(
    organizationId: string,
    options: {
      type?: ThreatIntelType;
      source?: ThreatIntelSource;
      value?: string;
      isActive?: boolean;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: ThreatIntelEntity[]; total: number }> {
    const { type, source, value, isActive, page = 1, limit = 50 } = options;

    const qb = this.threatIntelRepository.createQueryBuilder('intel')
      .where('intel.organizationId = :organizationId', { organizationId });

    if (type) qb.andWhere('intel.type = :type', { type });
    if (source) qb.andWhere('intel.source = :source', { source });
    if (value) qb.andWhere('intel.value = :value', { value });
    if (isActive !== undefined) qb.andWhere('intel.isActive = :isActive', { isActive });

    qb.orderBy('intel.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  async checkThreatIntel(event: SecurityEventEntity): Promise<void> {
    // Check source IP against threat intelligence
    if (event.sourceIp) {
      const matches = await this.threatIntelRepository.find({
        where: {
          organizationId: event.organizationId,
          isActive: true,
          type: In([ThreatIntelType.IP_REPUTATION]),
          value: event.sourceIp,
        },
      });

      if (matches.length > 0) {
        await this.createAlert(event.organizationId, {
          eventId: event.id,
          alertType: AlertType.THREAT_INTEL,
          severity: EventSeverity.HIGH,
          title: `Threat intelligence match: ${event.sourceIp}`,
          description: `Source IP matched threat intelligence`,
          context: { threatIntelIds: matches.map(m => m.id) },
          riskScore: 80,
        });
      }
    }

    // Check other indicators
    // ...
  }

  // ==================== ASSET MANAGEMENT ====================

  async createAsset(
    organizationId: string,
    data: {
      assetType: AssetType;
      criticality: AssetCriticality;
      identifier: string;
      name?: string;
      description?: string;
      ipAddress?: string;
      hostname?: string;
      macAddress?: string;
      metadata?: Record<string, any>;
      ownerId?: string;
      department?: string;
      location?: string;
    },
  ): Promise<AssetEntity> {
    if (!data.identifier || !String(data.identifier).trim()) {
      throw new BadRequestException('An asset identifier is required');
    }
    if (!Object.values(AssetType).includes(data.assetType)) {
      throw new BadRequestException(
        `Unknown asset type "${data.assetType}". Expected one of: ${Object.values(AssetType).join(', ')}`,
      );
    }

    const existing = await this.assetRepository.findOne({
      where: { organizationId, identifier: data.identifier, isActive: true },
    });

    if (existing) {
      throw new ConflictException(
        `Asset "${data.identifier}" already exists in this organisation`,
      );
    }

    const asset = this.assetRepository.create({
      ...data,
      organizationId,
      isActive: true,
      riskScore: 0,
    });

    return this.assetRepository.save(asset);
  }

  async getAsset(id: string, organizationId: string): Promise<AssetEntity> {
    const asset = await this.assetRepository.findOne({
      where: { id, organizationId },
      relations: ['vulnerabilities'],
    });

    if (!asset) {
      throw new NotFoundException(`Asset ${id} not found`);
    }

    return asset;
  }

  async getAssets(organizationId: string, assetType?: AssetType, criticality?: AssetCriticality): Promise<AssetEntity[]> {
    const qb = this.assetRepository.createQueryBuilder('asset')
      .where('asset.organizationId = :organizationId', { organizationId })
      .andWhere('asset.isActive = true');

    if (assetType) qb.andWhere('asset.assetType = :assetType', { assetType });
    if (criticality) qb.andWhere('asset.criticality = :criticality', { criticality });

    return qb.orderBy('asset.riskScore', 'DESC').getMany();
  }

  async updateAssetRiskScore(id: string, organizationId: string): Promise<AssetEntity> {
    const asset = await this.getAsset(id, organizationId);

    // Calculate risk score based on vulnerabilities
    const vulns = await this.vulnerabilityRepository.find({
      where: { assetId: id, organizationId, status: In([VulnerabilityStatus.OPEN, VulnerabilityStatus.IN_PROGRESS]) },
    });

    let riskScore = 0;
    for (const vuln of vulns) {
      switch (vuln.severity) {
        case VulnerabilitySeverity.CRITICAL: riskScore += 25; break;
        case VulnerabilitySeverity.HIGH: riskScore += 15; break;
        case VulnerabilitySeverity.MEDIUM: riskScore += 8; break;
        case VulnerabilitySeverity.LOW: riskScore += 3; break;
      }
    }

    asset.riskScore = Math.min(100, riskScore);
    asset.lastSeenAt = new Date();
    return this.assetRepository.save(asset);
  }

  // ==================== VULNERABILITY MANAGEMENT ====================

  async createVulnerability(
    organizationId: string,
    data: {
      assetId: string;
      cveId?: string;
      title: string;
      description?: string;
      severity: VulnerabilitySeverity;
      cvssScore?: number;
      cvssVector?: Record<string, any>;
      affectedSoftware?: Record<string, any>;
    },
  ): Promise<VulnerabilityEntity> {
    if (!Object.values(VulnerabilitySeverity).includes(data.severity)) {
      throw new BadRequestException(
        `Unknown severity "${data.severity}". Expected one of: ${Object.values(VulnerabilitySeverity).join(', ')}`,
      );
    }
    if (!data.title || !String(data.title).trim()) {
      throw new BadRequestException('A vulnerability title is required');
    }

    const asset = await this.assetRepository.findOne({
      where: { id: data.assetId, organizationId },
    });

    if (!asset) {
      throw new NotFoundException(`Asset ${data.assetId} not found`);
    }

    const vuln = this.vulnerabilityRepository.create({
      ...data,
      organizationId,
      status: VulnerabilityStatus.OPEN,
      discoveredAt: new Date(),
    });

    const saved = await this.vulnerabilityRepository.save(vuln);

    // Update asset risk score
    await this.updateAssetRiskScore(data.assetId, organizationId);

    return saved;
  }

  async getVulnerabilities(
    organizationId: string,
    options: {
      assetId?: string;
      severity?: VulnerabilitySeverity;
      status?: VulnerabilityStatus;
      cveId?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: VulnerabilityEntity[]; total: number }> {
    const { assetId, severity, status, cveId, page = 1, limit = 50 } = options;

    const qb = this.vulnerabilityRepository.createQueryBuilder('vuln')
      .where('vuln.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('vuln.asset', 'asset');

    if (assetId) qb.andWhere('vuln.assetId = :assetId', { assetId });
    if (severity) qb.andWhere('vuln.severity = :severity', { severity });
    if (status) qb.andWhere('vuln.status = :status', { status });
    if (cveId) qb.andWhere('vuln.cveId = :cveId', { cveId });

    qb.orderBy('vuln.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  async updateVulnerabilityStatus(
    id: string,
    organizationId: string,
    status: VulnerabilityStatus,
    userId: string,
    notes?: string,
  ): Promise<VulnerabilityEntity> {
    if (!Object.values(VulnerabilityStatus).includes(status)) {
      throw new BadRequestException(
        `Unknown status "${status}". Expected one of: ${Object.values(VulnerabilityStatus).join(', ')}`,
      );
    }

    const vuln = await this.vulnerabilityRepository.findOne({
      where: { id, organizationId },
    });

    if (!vuln) {
      throw new NotFoundException(`Vulnerability ${id} not found`);
    }

    vuln.status = status;
    if (status === VulnerabilityStatus.REMEDIATED) {
      vuln.remediatedAt = new Date();
      vuln.remediatedById = userId;
      vuln.remediationNotes = notes;
    }

    const saved = await this.vulnerabilityRepository.save(vuln);

    // Update asset risk score
    await this.updateAssetRiskScore(vuln.assetId, organizationId);

    return saved;
  }

  // ==================== CASE MANAGEMENT ====================

  async createCase(
    organizationId: string,
    data: {
      title: string;
      description?: string;
      priority?: CasePriority;
      assigneeId?: string;
      relatedAlertIds?: string[];
      relatedEventIds?: string[];
      tags?: string[];
      reporterId?: string;
    },
    userId: string,
  ): Promise<CaseEntity> {
    const caseEntity = this.caseRepository.create({
      ...data,
      organizationId,
      status: CaseStatus.OPEN,
      priority: data.priority || CasePriority.MEDIUM,
      reporterId: data.reporterId || userId,
      tags: data.tags || [],
      relatedAlertIds: data.relatedAlertIds || [],
      relatedEventIds: data.relatedEventIds || [],
    });

    const saved = await this.caseRepository.save(caseEntity);

    // Add activity
    await this.addCaseActivity(saved.id, organizationId, userId, 'case_created', 'Case created', { caseId: saved.id });

    // Link alerts
    if (data.relatedAlertIds) {
      for (const alertId of data.relatedAlertIds) {
        await this.alertRepository
          .createQueryBuilder()
          .update(AlertEntity)
          .set({ status: AlertStatus.INVESTIGATING })
          .where('id = :alertId', { alertId })
          .execute();
      }
    }

    this.eventEmitter.emit('siem.case.created', {
      caseId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getCase(id: string, organizationId: string): Promise<CaseEntity> {
    const caseEntity = await this.caseRepository.findOne({
      where: { id, organizationId },
      relations: ['activities', 'evidenceItems'],
    });

    if (!caseEntity) {
      throw new NotFoundException(`Case ${id} not found`);
    }

    return caseEntity;
  }

  async getCases(
    organizationId: string,
    options: {
      status?: CaseStatus;
      priority?: CasePriority;
      assigneeId?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: CaseEntity[]; total: number }> {
    const { status, priority, assigneeId, page = 1, limit = 50 } = options;

    const qb = this.caseRepository.createQueryBuilder('case')
      .where('case.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('case.status = :status', { status });
    if (priority) qb.andWhere('case.priority = :priority', { priority });
    if (assigneeId) qb.andWhere('case.assigneeId = :assigneeId', { assigneeId });

    qb.orderBy('case.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  async updateCase(
    id: string,
    organizationId: string,
    data: Partial<CaseEntity>,
    userId: string,
  ): Promise<CaseEntity> {
    const caseEntity = await this.getCase(id, organizationId);
    Object.assign(caseEntity, data);

    const saved = await this.caseRepository.save(caseEntity);

    // Add activity
    await this.addCaseActivity(id, organizationId, userId, 'case_updated', 'Case updated', { changes: data });

    return saved;
  }

  async addCaseActivity(
    caseId: string,
    organizationId: string,
    userId: string,
    action: string,
    details: string,
    metadata?: Record<string, any>,
  ): Promise<CaseActivityEntity> {
    const activity = this.caseActivityRepository.create({
      caseId,
      organizationId,
      userId,
      action,
      details,
      metadata,
    });

    return this.caseActivityRepository.save(activity);
  }

  async addCaseEvidence(
    caseId: string,
    organizationId: string,
    data: {
      name: string;
      type: EvidenceType;
      content?: Record<string, any>;
      fileUrl?: string;
      fileSize?: number;
      fileHash?: string;
    },
    userId: string,
  ): Promise<CaseEvidenceEntity> {
    const caseEntity = await this.getCase(caseId, organizationId);

    const evidence = this.caseEvidenceRepository.create({
      ...data,
      caseId,
      organizationId,
      collectedById: userId,
      collectedAt: new Date(),
    });

    const saved = await this.caseEvidenceRepository.save(evidence);

    // Add activity
    await this.addCaseActivity(caseId, organizationId, userId, 'evidence_added', `Evidence added: ${data.name}`, { evidenceId: saved.id });

    return saved;
  }

  // ==================== INCIDENT MANAGEMENT ====================

  async createIncident(
    organizationId: string,
    data: {
      title: string;
      description?: string;
      severity: EventSeverity;
      affectedAssets?: string[];
      affectedUsers?: string[];
      attackVector?: Record<string, any>;
      indicators?: Record<string, any>;
      assigneeId?: string;
      reporterId?: string;
      detectedAt?: Date;
    },
    userId: string,
  ): Promise<IncidentEntity> {
    const incident = this.incidentRepository.create({
      ...data,
      organizationId,
      status: IncidentStatus.OPEN,
      reporterId: data.reporterId || userId,
      detectedAt: data.detectedAt || new Date(),
      affectedAssets: data.affectedAssets || [],
      affectedUsers: data.affectedUsers || [],
    });

    const saved = await this.incidentRepository.save(incident);

    // Add timeline entry
    await this.addIncidentTimeline(saved.id, organizationId, userId, 'incident_created', 'Incident created', { incidentId: saved.id });

    this.eventEmitter.emit('siem.incident.created', {
      incidentId: saved.id,
      organizationId,
      userId,
    });

    return saved;
  }

  async getIncident(id: string, organizationId: string): Promise<IncidentEntity> {
    const incident = await this.incidentRepository.findOne({
      where: { id, organizationId },
      relations: ['timeline'],
    });

    if (!incident) {
      throw new NotFoundException(`Incident ${id} not found`);
    }

    return incident;
  }

  async getIncidents(
    organizationId: string,
    options: {
      status?: IncidentStatus;
      severity?: EventSeverity;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ data: IncidentEntity[]; total: number }> {
    const { status, severity, page = 1, limit = 50 } = options;

    const qb = this.incidentRepository.createQueryBuilder('incident')
      .where('incident.organizationId = :organizationId', { organizationId });

    if (status) qb.andWhere('incident.status = :status', { status });
    if (severity) qb.andWhere('incident.severity = :severity', { severity });

    qb.orderBy('incident.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return { data, total };
  }

  async updateIncidentStatus(
    id: string,
    organizationId: string,
    status: IncidentStatus,
    userId: string,
    details?: string,
  ): Promise<IncidentEntity> {
    const incident = await this.getIncident(id, organizationId);

    const previousStatus = incident.status;
    incident.status = status;

    const now = new Date();
    switch (status) {
      case IncidentStatus.CONTAINED:
        incident.containedAt = now;
        break;
      case IncidentStatus.ERADICATED:
        incident.eradicatedAt = now;
        break;
      case IncidentStatus.RECOVERING:
        incident.recoveredAt = now;
        break;
      case IncidentStatus.CLOSED:
        incident.closedAt = now;
        break;
    }

    await this.incidentRepository.save(incident);

    // Add timeline entry
    await this.addIncidentTimeline(id, organizationId, userId, `status_changed_${status}`, `Status changed from ${previousStatus} to ${status}`, { previousStatus, newStatus: status, details });

    return incident;
  }

  private async addIncidentTimeline(
    incidentId: string,
    organizationId: string,
    userId: string,
    action: string,
    details: string,
    metadata?: Record<string, any>,
  ): Promise<IncidentTimelineEntity> {
    const timeline = this.incidentTimelineRepository.create({
      incidentId,
      organizationId,
      userId,
      action,
      details,
      metadata,
      timestamp: new Date(),
    });

    return this.incidentTimelineRepository.save(timeline);
  }

  // ==================== COMPLIANCE ====================

  async listComplianceFrameworks(organizationId: string): Promise<ComplianceFrameworkEntity[]> {
    return this.frameworkRepository.find({
      where: { organizationId, isActive: true },
      relations: ['controls'],
      order: { createdAt: 'DESC' },
    });
  }

  async createComplianceFramework(
    organizationId: string,
    data: {
      name: string;
      description?: string;
      requirements?: Record<string, any>;
    },
  ): Promise<ComplianceFrameworkEntity> {
    const framework = this.frameworkRepository.create({
      ...data,
      organizationId,
      isActive: true,
    });

    return this.frameworkRepository.save(framework);
  }

  async createComplianceControl(
    frameworkId: string,
    organizationId: string,
    data: {
      controlId: string;
      name: string;
      description?: string;
      implementationGuidance?: Record<string, any>;
      responsiblePartyId?: string;
      nextAssessmentAt?: Date;
    },
  ): Promise<ComplianceControlEntity> {
    const framework = await this.frameworkRepository.findOne({
      where: { id: frameworkId, organizationId },
    });

    if (!framework) {
      throw new NotFoundException(`Framework ${frameworkId} not found`);
    }

    const control = this.controlRepository.create({
      ...data,
      frameworkId,
      organizationId,
      status: ControlStatus.NOT_IMPLEMENTED,
    });

    return this.controlRepository.save(control);
  }

  // ==================== DASHBOARD & ANALYTICS ====================

  async getSecurityDashboard(organizationId: string): Promise<any> {
    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7d = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      events24h,
      events7d,
      alertsOpen,
      alertsCritical,
      casesOpen,
      incidentsOpen,
      vulnsCritical,
      vulnsHigh,
      assetsAtRisk,
    ] = await Promise.all([
      this.eventRepository.count({ where: { organizationId, timestamp: MoreThanOrEqual(last24h) } }),
      this.eventRepository.count({ where: { organizationId, timestamp: MoreThanOrEqual(last7d) } }),
      this.alertRepository.count({ where: { organizationId, status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED, AlertStatus.INVESTIGATING]) } }),
      this.alertRepository.count({ where: { organizationId, severity: EventSeverity.CRITICAL, status: In([AlertStatus.OPEN, AlertStatus.ACKNOWLEDGED, AlertStatus.INVESTIGATING]) } }),
      this.caseRepository.count({ where: { organizationId, status: In([CaseStatus.OPEN, CaseStatus.IN_PROGRESS]) } }),
      this.incidentRepository.count({ where: { organizationId, status: In([IncidentStatus.OPEN, IncidentStatus.INVESTIGATING, IncidentStatus.CONTAINED]) } }),
      this.vulnerabilityRepository.count({ where: { organizationId, severity: VulnerabilitySeverity.CRITICAL, status: VulnerabilityStatus.OPEN } }),
      this.vulnerabilityRepository.count({ where: { organizationId, severity: VulnerabilitySeverity.HIGH, status: VulnerabilityStatus.OPEN } }),
      this.assetRepository.count({ where: { organizationId, isActive: true, riskScore: MoreThanOrEqual(50) } }),
    ]);

    // Top event types
    const topEventTypes = await this.eventRepository
      .createQueryBuilder('event')
      .select('event.eventType', 'type')
      .addSelect('COUNT(*)', 'count')
      .where('event.organizationId = :organizationId', { organizationId })
      .andWhere('event.timestamp >= :last24h', { last24h })
      .groupBy('event.eventType')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    // Top source IPs
    const topSourceIps = await this.eventRepository
      .createQueryBuilder('event')
      .select('event.sourceIp', 'ip')
      .addSelect('COUNT(*)', 'count')
      .where('event.organizationId = :organizationId', { organizationId })
      .andWhere('event.timestamp >= :last24h', { last24h })
      .andWhere('event.sourceIp IS NOT NULL')
      .groupBy('event.sourceIp')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    return {
      summary: {
        events24h,
        events7d,
        alertsOpen,
        alertsCritical,
        casesOpen,
        incidentsOpen,
        vulnsCritical,
        vulnsHigh,
        assetsAtRisk,
      },
      topEventTypes,
      topSourceIps,
      timestamp: now,
    };
  }

  // ==================== SCHEDULED TASKS ====================

  @Cron(CronExpression.EVERY_5_MINUTES)
  async evaluateScheduledRules(): Promise<void> {
    this.logger.debug('Evaluating scheduled rules...');

    const rules = await this.ruleRepository.find({
      where: { status: RuleStatus.ACTIVE, ruleType: In([RuleType.FREQUENCY, RuleType.CORRELATION, RuleType.ANOMALY]) },
    });

    for (const rule of rules) {
      if (rule.schedule && this.shouldRunRule(rule.schedule)) {
        try {
          await this.executeScheduledRule(rule);
        } catch (error) {
          this.logger.error(`Scheduled rule execution failed for rule ${rule.id}: ${error.message}`);
        }
      }
    }
  }

  private shouldRunRule(schedule: any): boolean {
    // Simplified cron-like scheduling
    return true;
  }

  private async executeScheduledRule(rule: RuleEntity): Promise<void> {
    // This would execute scheduled rules
    this.logger.debug(`Executing scheduled rule ${rule.id}`);
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupOldData(): Promise<void> {
    this.logger.log('Running daily SIEM cleanup...');

    // Clean up old events (older than 1 year)
    const cutoffDate = new Date();
    cutoffDate.setFullYear(cutoffDate.getFullYear() - 1);

    await this.eventRepository
      .createQueryBuilder()
      .delete()
      .where('timestamp < :cutoffDate', { cutoffDate })
      .execute();

    // Clean up old rule executions
    const executionCutoff = new Date();
    executionCutoff.setDate(executionCutoff.getDate() - 30);

    await this.ruleExecutionRepository
      .createQueryBuilder()
      .delete()
      .where('createdAt < :cutoff', { cutoff: executionCutoff })
      .execute();

    // Clean up expired threat intel
    await this.threatIntelRepository
      .createQueryBuilder()
      .delete()
      .where('expiresAt IS NOT NULL')
      .andWhere('expiresAt < :now', { now: new Date() })
      .execute();

    this.logger.log('Daily SIEM cleanup completed');
  }

  @Cron(CronExpression.EVERY_HOUR)
  async updateAssetRiskScores(): Promise<void> {
    this.logger.debug('Updating asset risk scores...');

    const assets = await this.assetRepository.find({
      where: { isActive: true },
    });

    for (const asset of assets) {
      await this.updateAssetRiskScore(asset.id, asset.organizationId);
    }
  }
}
