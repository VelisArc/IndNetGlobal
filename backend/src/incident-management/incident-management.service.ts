import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, MoreThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';

import {
  Incident,
  IncidentSeverity,
  IncidentStatus,
  IncidentSource,
} from './entities/incident.entity';
import {
  IncidentTimelineEvent,
  TimelineEventType,
} from './entities/incident-timeline-event.entity';
import {
  IncidentActionItem,
  ActionItemStatus,
} from './entities/incident-action-item.entity';
import {
  IncidentCommunication,
  CommunicationChannel,
  CommunicationStatus,
  CommunicationAudience,
} from './entities/incident-communication.entity';
import {
  ServiceLevelObjective,
  SLOStatus,
} from './entities/service-level-objective.entity';
import { ErrorBudgetSnapshot } from './entities/error-budget-snapshot.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';

const SEVERITY_WEIGHT: Record<IncidentSeverity, number> = {
  [IncidentSeverity.SEV1_CRITICAL]: 4,
  [IncidentSeverity.SEV2_MAJOR]: 3,
  [IncidentSeverity.SEV3_MINOR]: 2,
  [IncidentSeverity.SEV4_LOW]: 1,
};

const STATUS_TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  [IncidentStatus.DETECTED]: [IncidentStatus.TRIAGED, IncidentStatus.CANCELLED],
  [IncidentStatus.TRIAGED]: [IncidentStatus.INVESTIGATING, IncidentStatus.CANCELLED],
  [IncidentStatus.INVESTIGATING]: [IncidentStatus.IDENTIFIED, IncidentStatus.MITIGATING, IncidentStatus.CANCELLED],
  [IncidentStatus.IDENTIFIED]: [IncidentStatus.MITIGATING, IncidentStatus.INVESTIGATING],
  [IncidentStatus.MITIGATING]: [IncidentStatus.MONITORING, IncidentStatus.RESOLVED],
  [IncidentStatus.MONITORING]: [IncidentStatus.RESOLVED, IncidentStatus.INVESTIGATING],
  [IncidentStatus.RESOLVED]: [IncidentStatus.POST_MORTEM, IncidentStatus.CLOSED],
  [IncidentStatus.POST_MORTEM]: [IncidentStatus.CLOSED, IncidentStatus.RESOLVED],
  [IncidentStatus.CLOSED]: [],
  [IncidentStatus.CANCELLED]: [],
};

@Injectable()
export class IncidentManagementService {
  constructor(
    @InjectRepository(Incident)
    private readonly incidentRepository: Repository<Incident>,
    @InjectRepository(IncidentTimelineEvent)
    private readonly timelineRepository: Repository<IncidentTimelineEvent>,
    @InjectRepository(IncidentActionItem)
    private readonly actionItemRepository: Repository<IncidentActionItem>,
    @InjectRepository(IncidentCommunication)
    private readonly communicationRepository: Repository<IncidentCommunication>,
    @InjectRepository(ServiceLevelObjective)
    private readonly sloRepository: Repository<ServiceLevelObjective>,
    @InjectRepository(ErrorBudgetSnapshot)
    private readonly snapshotRepository: Repository<ErrorBudgetSnapshot>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  // ==================== INCIDENT CRUD ====================

  async createIncident(
    organizationId: string,
    userId: string,
    data: {
      title: string;
      description?: string;
      severity?: IncidentSeverity;
      source?: IncidentSource;
      serviceId?: string;
      serviceName?: string;
      impact?: Partial<Incident['impact']>;
      detection?: Partial<Incident['detection']>;
      tags?: string[];
      metadata?: Record<string, unknown>;
    },
  ): Promise<Incident> {
    const org = await this.organizationRepository.findOne({ where: { id: organizationId } });
    if (!org) throw new NotFoundException('Organization not found');

    const count = await this.incidentRepository.count({ where: { organizationId } });
    const incidentNumber = `INC-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const severity = data.severity ?? IncidentSeverity.SEV3_MINOR;
    const now = new Date().toISOString();

    const incident = this.incidentRepository.create({
      organizationId,
      incidentNumber,
      title: data.title,
      description: data.description,
      severity,
      status: IncidentStatus.DETECTED,
      source: data.source ?? IncidentSource.MANUAL,
      serviceId: data.serviceId,
      serviceName: data.serviceName,
      reporterId: userId,
      commanderId: severity === IncidentSeverity.SEV1_CRITICAL ? userId : undefined,
      responders: [{ userId, role: 'commander', team: 'incident-response', joinedAt: now, leftAt: null }],
      impact: {
        affectedSystems: data.impact?.affectedSystems ?? [],
        affectedUsers: data.impact?.affectedUsers ?? 0,
        affectedOrganizations: data.impact?.affectedOrganizations ?? 0,
        businessImpact: data.impact?.businessImpact ?? 'minor',
        revenueImpact: data.impact?.revenueImpact ?? null,
        currency: data.impact?.currency ?? null,
        customerFacing: data.impact?.customerFacing ?? false,
        dataLoss: data.impact?.dataLoss ?? false,
        securityBreach: data.impact?.securityBreach ?? false,
        complianceImpact: data.impact?.complianceImpact ?? [],
        geographicScope: data.impact?.geographicScope ?? [],
        description: data.impact?.description ?? '',
      },
      detection: {
        detectedAt: data.detection?.detectedAt ?? now,
        detectedBy: data.detection?.detectedBy ?? userId,
        detectionMethod: data.detection?.detectionMethod ?? 'manual',
        alertId: data.detection?.alertId ?? null,
        alertName: data.detection?.alertName ?? null,
        signalSource: data.detection?.signalSource ?? null,
        initialSignal: data.detection?.initialSignal ?? {},
      },
      metrics: {
        timeToDetectMinutes: 0,
        timeToAcknowledgeMinutes: null,
        timeToMitigateMinutes: null,
        timeToResolveMinutes: null,
        totalDowntimeMinutes: 0,
        errorBudgetBurned: 0,
        affectedRequests: 0,
        peakErrorRate: 0,
        peakLatencyMs: 0,
      },
      timeline: [{ timestamp: now, event: 'incident_created', actor: userId, details: { severity, source: data.source } }],
      rootCause: {
        identified: false,
        category: null,
        description: null,
        contributingFactors: [],
        contributingIncidents: [],
        fiveWhys: [],
        identifiedAt: null,
        identifiedBy: null,
      },
      resolution: {
        summary: null,
        mitigation: null,
        permanentFix: null,
        deployId: null,
        rollbackPerformed: false,
        verifiedAt: null,
        verifiedBy: null,
        monitoringPlan: null,
      },
      postMortem: {
        required: severity === IncidentSeverity.SEV1_CRITICAL || severity === IncidentSeverity.SEV2_MAJOR,
        status: 'not_started',
        documentUrl: null,
        publishedAt: null,
        lessonsLearned: [],
        actionItemsCount: 0,
        blameless: true,
        reviewer: null,
      },
      communication: {
        statusPagePublished: false,
        statusPageUrl: null,
        internalNotified: false,
        customersNotified: false,
        notificationChannels: [],
        lastUpdateAt: null,
        updateFrequencyMinutes: 30,
      },
      related: {
        relatedIncidents: [],
        parentIncidentId: null,
        childIncidents: [],
        relatedChanges: [],
        relatedAlerts: data.detection?.alertId ? [String(data.detection.alertId)] : [],
        relatedTickets: [],
      },
      tags: data.tags ?? [],
      metadata: data.metadata ?? {},
    });

    const saved = await this.incidentRepository.save(incident);
    await this.addTimelineEvent(saved.id, organizationId, TimelineEventType.CREATED, 'Incident created', userId, { severity });
    await this.notifyResponders(saved, 'incident.created', userId);

    this.eventEmitter.emit('incident.created', { incident: saved, userId });
    await this.auditService.log({
      action: 'incident.created',
      resourceType: 'incident',
      resourceId: saved.id,
      userId,
      organizationId,
      metadata: { incidentNumber, severity, serviceId: data.serviceId },
    });

    return saved;
  }

  async getIncident(id: string, organizationId: string): Promise<Incident> {
    const incident = await this.incidentRepository.findOne({
      where: { id, organizationId },
      relations: ['commander', 'reporter', 'resolver', 'timelineEvents', 'actionItems', 'communications'],
    });
    if (!incident) throw new NotFoundException('Incident not found');
    return incident;
  }

  async listIncidents(
    organizationId: string,
    options: {
      status?: IncidentStatus;
      severity?: IncidentSeverity;
      serviceId?: string;
      commanderId?: string;
      fromDate?: string;
      toDate?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ): Promise<{ incidents: Incident[]; total: number }> {
    const qb = this.incidentRepository.createQueryBuilder('incident')
      .where('incident.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('incident.commander', 'commander')
      .leftJoinAndSelect('incident.reporter', 'reporter');

    if (options.status) qb.andWhere('incident.status = :status', { status: options.status });
    if (options.severity) qb.andWhere('incident.severity = :severity', { severity: options.severity });
    if (options.serviceId) qb.andWhere('incident.serviceId = :serviceId', { serviceId: options.serviceId });
    if (options.commanderId) qb.andWhere('incident.commanderId = :commanderId', { commanderId: options.commanderId });
    if (options.fromDate) qb.andWhere('incident.createdAt >= :fromDate', { fromDate: options.fromDate });
    if (options.toDate) qb.andWhere('incident.createdAt <= :toDate', { toDate: options.toDate });
    if (options.search) {
      qb.andWhere('(incident.title ILIKE :search OR incident.description ILIKE :search OR incident.incidentNumber ILIKE :search)', { search: `%${options.search}%` });
    }

    qb.orderBy('incident.createdAt', 'DESC');
    const page = options.page ?? 1;
    const limit = options.limit ?? 20;
    qb.skip((page - 1) * limit).take(limit);

    const [incidents, total] = await qb.getManyAndCount();
    return { incidents, total };
  }

  async acknowledgeIncident(id: string, organizationId: string, userId: string): Promise<Incident> {
    const incident = await this.getIncident(id, organizationId);
    if (incident.status !== IncidentStatus.DETECTED) {
      throw new BadRequestException('Incident cannot be acknowledged in current state');
    }
    incident.status = IncidentStatus.TRIAGED;
    incident.acknowledgedAt = new Date();
    incident.metrics.timeToAcknowledgeMinutes = this.minutesBetween(incident.createdAt, incident.acknowledgedAt);
    const saved = await this.incidentRepository.save(incident);
    await this.addTimelineEvent(id, organizationId, TimelineEventType.ACKNOWLEDGED, 'Incident acknowledged', userId, {});
    this.eventEmitter.emit('incident.acknowledged', { incident: saved, userId });
    return saved;
  }

  async transitionStatus(
    id: string,
    organizationId: string,
    userId: string,
    targetStatus: IncidentStatus,
    note?: string,
  ): Promise<Incident> {
    const incident = await this.getIncident(id, organizationId);
    if (!STATUS_TRANSITIONS[incident.status].includes(targetStatus)) {
      throw new BadRequestException(
        `Invalid transition from ${incident.status} to ${targetStatus}`,
      );
    }

    const previousStatus = incident.status;
    incident.status = targetStatus;
    const now = new Date();

    if (targetStatus === IncidentStatus.INVESTIGATING) incident.metrics.timeToAcknowledgeMinutes = incident.metrics.timeToAcknowledgeMinutes ?? this.minutesBetween(incident.createdAt, now);
    if (targetStatus === IncidentStatus.MITIGATING) {
      incident.mitigatedAt = now;
      incident.metrics.timeToMitigateMinutes = this.minutesBetween(incident.createdAt, now);
    }
    if (targetStatus === IncidentStatus.RESOLVED) {
      incident.resolvedAt = now;
      incident.metrics.timeToResolveMinutes = this.minutesBetween(incident.createdAt, now);
      incident.metrics.totalDowntimeMinutes = this.minutesBetween(incident.createdAt, now);
      if (!incident.rootCause.identified) {
        throw new BadRequestException('Root cause must be identified before resolving');
      }
    }
    if (targetStatus === IncidentStatus.CLOSED) incident.closedAt = now;

    const saved = await this.incidentRepository.save(incident);
    await this.addTimelineEvent(id, organizationId, TimelineEventType.STATUS_CHANGED, `Status: ${previousStatus} → ${targetStatus}`, userId, { previousStatus, targetStatus, note });
    await this.auditService.log({
      action: 'incident.status_changed',
      resourceType: 'incident',
      resourceId: id,
      userId,
      organizationId,
      metadata: { previousStatus, targetStatus },
    });
    this.eventEmitter.emit('incident.status_changed', { incident: saved, previousStatus, userId });
    return saved;
  }

  async updateSeverity(
    id: string,
    organizationId: string,
    userId: string,
    severity: IncidentSeverity,
    reason: string,
  ): Promise<Incident> {
    const incident = await this.getIncident(id, organizationId);
    const previous = incident.severity;
    incident.severity = severity;
    incident.postMortem.required = SEVERITY_WEIGHT[severity] >= SEVERITY_WEIGHT[IncidentSeverity.SEV2_MAJOR] || incident.postMortem.required;
    const saved = await this.incidentRepository.save(incident);
    await this.addTimelineEvent(id, organizationId, TimelineEventType.SEVERITY_CHANGED, `Severity: ${previous} → ${severity}`, userId, { previous, severity, reason });
    if (SEVERITY_WEIGHT[severity] > SEVERITY_WEIGHT[previous]) {
      await this.notifyResponders(saved, 'incident.escalated', userId);
    }
    this.eventEmitter.emit('incident.severity_changed', { incident: saved, previous, userId });
    return saved;
  }

  async assignCommander(id: string, organizationId: string, userId: string, commanderId: string): Promise<Incident> {
    const incident = await this.getIncident(id, organizationId);
    const commander = await this.userRepository.findOne({ where: { id: commanderId } });
    if (!commander) throw new NotFoundException('Commander not found');
    incident.commanderId = commanderId;
    const saved = await this.incidentRepository.save(incident);
    await this.addTimelineEvent(id, organizationId, TimelineEventType.ASSIGNED, 'Incident commander assigned', userId, { commanderId });
    return saved;
  }

  async recordRootCause(
    id: string,
    organizationId: string,
    userId: string,
    data: { category: string; description: string; contributingFactors?: string[]; fiveWhys?: string[] },
  ): Promise<Incident> {
    const incident = await this.getIncident(id, organizationId);
    incident.rootCause = {
      ...incident.rootCause,
      identified: true,
      category: data.category,
      description: data.description,
      contributingFactors: data.contributingFactors ?? [],
      fiveWhys: data.fiveWhys ?? [],
      identifiedAt: new Date().toISOString(),
      identifiedBy: userId,
    };
    const saved = await this.incidentRepository.save(incident);
    await this.addTimelineEvent(id, organizationId, TimelineEventType.ROOT_CAUSE_IDENTIFIED, 'Root cause identified', userId, { category: data.category });
    this.eventEmitter.emit('incident.root_cause_identified', { incident: saved, userId });
    return saved;
  }

  // ==================== TIMELINE ====================

  async addTimelineEvent(
    incidentId: string,
    organizationId: string,
    eventType: TimelineEventType,
    title: string,
    actorId?: string,
    details: Record<string, unknown> = {},
  ): Promise<IncidentTimelineEvent> {
    const event = this.timelineRepository.create({
      incidentId,
      eventType,
      title,
      actorId,
      details: { ...details, changedFields: Object.keys(details) },
    });
    // organizationId is denormalized from the incident when needed; timeline
    // events are always accessed through their parent incident.
    return this.timelineRepository.save(event);
  }

  async getTimeline(incidentId: string, organizationId: string): Promise<IncidentTimelineEvent[]> {
    await this.getIncident(incidentId, organizationId);
    return this.timelineRepository.find({
      where: { incidentId },
      order: { createdAt: 'ASC' },
    });
  }

  // ==================== ACTION ITEMS ====================

  async createActionItem(
    incidentId: string,
    organizationId: string,
    userId: string,
    data: {
      title: string;
      description?: string;
      assigneeId?: string;
      type?: any;
      priority?: number;
      dueDate?: string;
      successCriteria?: string[];
    },
  ): Promise<IncidentActionItem> {
    const incident = await this.getIncident(incidentId, organizationId);
    const item = this.actionItemRepository.create({
      incidentId,
      organizationId,
      title: data.title,
      description: data.description,
      assigneeId: data.assigneeId,
      createdById: userId,
      type: data.type ?? 'corrective',
      status: data.assigneeId ? ActionItemStatus.ASSIGNED : ActionItemStatus.OPEN,
      priority: data.priority ?? 3,
      dueDate: data.dueDate ? new Date(data.dueDate) : undefined,
      successCriteria: { criteria: data.successCriteria ?? [], measurableTargets: [], verificationMethod: null },
      evidence: [],
      dependencies: { blockedBy: [], blocks: [] },
      tracking: { externalSystem: null, externalId: null, externalUrl: null, lastSyncedAt: null },
      notifications: { onAssigned: true, onDue: true, onOverdue: true, onCompleted: true, channels: ['email'] },
    });
    const saved = await this.actionItemRepository.save(item);
    incident.postMortem.actionItemsCount += 1;
    await this.incidentRepository.save(incident);
    this.eventEmitter.emit('incident.action_item_created', { item: saved, userId });
    return saved;
  }

  async updateActionItem(
    itemId: string,
    organizationId: string,
    status: ActionItemStatus,
    note?: string,
  ): Promise<IncidentActionItem> {
    const item = await this.actionItemRepository.findOne({ where: { id: itemId, organizationId } });
    if (!item) throw new NotFoundException('Action item not found');
    item.status = status;
    if (status === ActionItemStatus.COMPLETED) item.completedAt = new Date();
    const saved = await this.actionItemRepository.save(item);
    this.eventEmitter.emit('incident.action_item_updated', { item: saved, note });
    return saved;
  }

  async listActionItems(incidentId: string, organizationId: string): Promise<IncidentActionItem[]> {
    await this.getIncident(incidentId, organizationId);
    return this.actionItemRepository.find({ where: { incidentId }, order: { priority: 'ASC' } });
  }

  // ==================== COMMUNICATIONS ====================

  async createCommunication(
    incidentId: string,
    organizationId: string,
    userId: string,
    data: {
      subject: string;
      message: string;
      channel?: CommunicationChannel;
      audience?: CommunicationAudience;
      recipients?: Array<{ type: 'user' | 'team' | 'email' | 'distribution_list'; identifier: string }>;
    },
  ): Promise<IncidentCommunication> {
    await this.getIncident(incidentId, organizationId);
    const comm = this.communicationRepository.create({
      incidentId,
      organizationId,
      authorId: userId,
      channel: data.channel ?? CommunicationChannel.EMAIL,
      audience: data.audience ?? CommunicationAudience.INTERNAL,
      status: CommunicationStatus.PENDING,
      subject: data.subject,
      message: data.message,
      recipients: (data.recipients ?? []).map((r) => ({ ...r, status: 'pending' as const, sentAt: null, error: null })),
      template: { templateId: null, variables: {}, renderedContent: null, locale: 'en' },
      delivery: { attempts: 0, lastAttemptAt: null, deliveredAt: null, externalId: null, response: null, error: null },
      analytics: { opened: 0, clicked: 0, bounced: 0, unsubscribed: 0, lastOpenedAt: null },
    } as any);
    const saved = (await this.communicationRepository.save(comm)) as unknown as IncidentCommunication;
    this.eventEmitter.emit('incident.communication_created', { communication: saved, userId });
    return saved;
  }

  async listCommunications(incidentId: string, organizationId: string): Promise<IncidentCommunication[]> {
    await this.getIncident(incidentId, organizationId);
    return this.communicationRepository.find({ where: { incidentId }, order: { createdAt: 'DESC' } });
  }

  // ==================== SLO / ERROR BUDGET ====================

  async createSLO(
    organizationId: string,
    userId: string,
    data: {
      key: string;
      name: string;
      description?: string;
      serviceId: string;
      serviceName: string;
      sliType?: any;
      sli: Partial<ServiceLevelObjective['sli']>;
      target: Partial<ServiceLevelObjective['target']>;
    },
  ): Promise<ServiceLevelObjective> {
    const existing = await this.sloRepository.findOne({ where: { key: data.key } });
    if (existing) throw new BadRequestException('SLO key already exists');

    const targetValue = data.target.value ?? 99.9;
    const totalBudget = 100 - targetValue;
    const slo = this.sloRepository.create({
      organizationId,
      createdById: userId,
      key: data.key,
      name: data.name,
      description: data.description,
      serviceId: data.serviceId,
      serviceName: data.serviceName,
      sliType: data.sliType ?? 'availability',
      status: SLOStatus.ACTIVE,
      sli: {
        description: data.sli.description ?? '',
        query: data.sli.query ?? '',
        dataSource: data.sli.dataSource ?? 'default',
        namespace: data.sli.namespace ?? 'default',
        goodEvents: data.sli.goodEvents ?? 'good',
        totalEvents: data.sli.totalEvents ?? 'total',
        aggregation: data.sli.aggregation ?? 'ratio',
        percentile: data.sli.percentile ?? null,
        unit: data.sli.unit ?? 'percent',
      },
      target: {
        value: targetValue,
        operator: data.target.operator ?? 'gte',
        window: data.target.window ?? 'rolling',
        windowDays: data.target.windowDays ?? 30,
        timezone: data.target.timezone ?? 'UTC',
        calendarType: data.target.calendarType ?? 'monthly',
      },
      errorBudget: {
        policy: 'standard',
        totalBudget,
        consumed: 0,
        remaining: totalBudget,
        remainingPercentage: 100,
        burnRate: 0,
        burnRateThreshold: 2,
        alertThresholds: [
          { burnRate: 2, windowMinutes: 60, severity: 'warning', channels: ['email'] },
          { burnRate: 14, windowMinutes: 60, severity: 'critical', channels: ['email', 'pagerduty'] },
        ],
        resetPolicy: 'calendar',
      },
      alerting: {
        enabled: true,
        channels: ['email'],
        onBurnRate: true,
        onBudgetExhaustion: true,
        onBudgetLow: { enabled: true, thresholdPercentage: 25 },
        escalation: [{ level: 1, threshold: 2, recipients: [] }],
      },
      ownership: { team: 'platform', ownerId: userId, stakeholders: [], escalationPolicy: null },
      dependencies: { upstreamServices: [], downstreamServices: [], relatedSLOs: [] },
    });
    const saved = await this.sloRepository.save(slo);
    this.eventEmitter.emit('incident.slo_created', { slo: saved, userId });
    return saved;
  }

  async recordErrorBudgetSnapshot(
    sloId: string,
    organizationId: string,
    data: {
      observedValue: number;
      goodEvents: number;
      totalEvents: number;
      latencyP50Ms?: number;
      latencyP95Ms?: number;
      latencyP99Ms?: number;
    },
  ): Promise<ErrorBudgetSnapshot> {
    const slo = await this.sloRepository.findOne({ where: { id: sloId, organizationId } });
    if (!slo) throw new NotFoundException('SLO not found');

    const metTarget = slo.target.operator === 'gte'
      ? data.observedValue >= slo.target.value
      : data.observedValue <= slo.target.value;
    const badEvents = data.totalEvents - data.goodEvents;
    const errorRate = data.totalEvents > 0 ? (badEvents / data.totalEvents) * 100 : 0;

    // Compute burn rate relative to the error budget
    const expectedBadRate = slo.errorBudget.totalBudget / 100;
    const burnRate = expectedBadRate > 0 ? (errorRate / 100) / expectedBadRate : 0;

    const consumed = Math.min(slo.errorBudget.totalBudget, slo.errorBudget.consumed + (slo.errorBudget.totalBudget * (burnRate / (slo.target.windowDays * 24))));
    const remaining = Math.max(0, slo.errorBudget.totalBudget - consumed);

    const snapshot = this.snapshotRepository.create({
      sloId,
      organizationId,
      timestamp: new Date(),
      observedValue: data.observedValue,
      targetValue: slo.target.value,
      metTarget,
      budget: { consumed, remaining, remainingPercentage: slo.errorBudget.totalBudget > 0 ? (remaining / slo.errorBudget.totalBudget) * 100 : 0, burnRate },
      metrics: {
        goodEvents: data.goodEvents,
        totalEvents: data.totalEvents,
        badEvents,
        errorRate,
        latencyP50Ms: data.latencyP50Ms ?? null,
        latencyP95Ms: data.latencyP95Ms ?? null,
        latencyP99Ms: data.latencyP99Ms ?? null,
      },
      window: {
        start: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        end: new Date().toISOString(),
        durationMinutes: 60,
      },
    });
    const saved = await this.snapshotRepository.save(snapshot);

    slo.errorBudget.consumed = consumed;
    slo.errorBudget.remaining = remaining;
    slo.errorBudget.remainingPercentage = snapshot.budget.remainingPercentage;
    slo.errorBudget.burnRate = burnRate;
    if (remaining <= 0) slo.status = SLOStatus.BREACHED;
    await this.sloRepository.save(slo);

    if (burnRate >= slo.errorBudget.burnRateThreshold && slo.alerting.onBurnRate) {
      await this.notifyResponders({ id: sloId, incidentNumber: slo.key, title: slo.name, severity: IncidentSeverity.SEV2_MAJOR } as any, 'slo.burn_rate_high', null);
      this.eventEmitter.emit('slo.burn_rate_high', { slo, snapshot: saved });
    }

    return saved;
  }

  async listSLOs(organizationId: string, status?: SLOStatus): Promise<ServiceLevelObjective[]> {
    return this.sloRepository.find({
      where: status ? { organizationId, status } : { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getSLO(id: string, organizationId: string): Promise<ServiceLevelObjective> {
    const slo = await this.sloRepository.findOne({
      where: { id, organizationId },
      relations: ['snapshots'],
    });
    if (!slo) throw new NotFoundException('SLO not found');
    return slo;
  }

  // ==================== ANALYTICS ====================

  async getIncidentMetrics(organizationId: string, days = 30): Promise<any> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const incidents = await this.incidentRepository.find({
      where: { organizationId, createdAt: Between(since, new Date()) },
    });

    const bySeverity = Object.values(IncidentSeverity).reduce((acc, s) => {
      acc[s] = incidents.filter((i) => i.severity === s).length;
      return acc;
    }, {} as Record<string, number>);

    const byStatus = Object.values(IncidentStatus).reduce((acc, s) => {
      acc[s] = incidents.filter((i) => i.status === s).length;
      return acc;
    }, {} as Record<string, number>);

    const resolved = incidents.filter((i) => i.resolvedAt);
    const avgResolutionMinutes = resolved.length > 0
      ? resolved.reduce((sum, i) => sum + (i.metrics.timeToResolveMinutes ?? 0), 0) / resolved.length
      : 0;
    const avgDetectMinutes = incidents.length > 0
      ? incidents.reduce((sum, i) => sum + (i.metrics.timeToDetectMinutes ?? 0), 0) / incidents.length
      : 0;

    return {
      periodDays: days,
      totalIncidents: incidents.length,
      bySeverity,
      byStatus,
      averageResolutionMinutes: Math.round(avgResolutionMinutes * 100) / 100,
      averageDetectionMinutes: Math.round(avgDetectMinutes * 100) / 100,
      mttrMinutes: Math.round(avgResolutionMinutes * 100) / 100,
      resolvedCount: resolved.length,
      openCount: incidents.filter((i) => ![IncidentStatus.RESOLVED, IncidentStatus.CLOSED, IncidentStatus.CANCELLED].includes(i.status)).length,
      breachedSLOs: await this.sloRepository.count({ where: { organizationId, status: SLOStatus.BREACHED } }),
    };
  }

  // ==================== HELPERS ====================

  private minutesBetween(start: Date | string, end: Date | string): number {
    return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
  }

  private async notifyResponders(incident: Incident, event: string, userId: string | null): Promise<void> {
    if (!userId) return;
    try {
      await this.notificationsService.createNotification({
        userId,
        type: event,
        title: `Incident: ${incident.title}`,
        body: `${incident.incidentNumber} — ${incident.severity}`,
        priority: incident.severity === IncidentSeverity.SEV1_CRITICAL ? 'high' : 'normal',
      });
    } catch {
      // Notification delivery is best-effort; incident state is authoritative.
    }
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkSLOAlerts(): Promise<void> {
    const breached = await this.sloRepository.find({ where: { status: SLOStatus.ACTIVE } });
    for (const slo of breached) {
      if (slo.errorBudget.burnRate >= slo.errorBudget.burnRateThreshold) {
        this.eventEmitter.emit('slo.alert_check', { slo });
      }
    }
  }
}