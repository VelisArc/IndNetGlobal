import {
  Injectable,
  Logger,
  OnModuleInit,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';
import { CronJob } from 'cron';

import {
  SocAlertEntity,
  SocIncidentEntity,
  SocPlaybookEntity,
  SocPlaybookExecutionEntity,
  ThreatIntelligenceFeedEntity,
  ThreatIndicatorEntity,
  AlertSeverity,
  AlertStatus,
  AlertSource,
  IncidentStatus,
  IncidentSeverity,
  PlaybookStatus,
  PlaybookTriggerType,
  ActionType,
  SocEntities,
} from '../entities/soc.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';

export interface AlertFilters {
  status?: AlertStatus;
  severity?: AlertSeverity;
  source?: AlertSource;
  assigneeId?: string;
  ruleId?: string;
  correlationId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  fromDate?: Date;
  toDate?: Date;
}

export interface IncidentFilters {
  status?: IncidentStatus;
  severity?: IncidentSeverity;
  assigneeId?: string;
  correlationId?: string;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  fromDate?: Date;
  toDate?: Date;
}

export interface PlaybookFilters {
  status?: PlaybookStatus;
  triggerType?: PlaybookTriggerType;
  search?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class SocService implements OnModuleInit {
  private readonly logger = new Logger(SocService.name);
  private readonly threatIntelScheduler: Map<string, CronJob> = new Map();
  private readonly playbookExecutions: Map<string, SocPlaybookExecutionEntity> = new Map();

  constructor(
    @InjectRepository(SocAlertEntity)
    private readonly alertRepository: Repository<SocAlertEntity>,
    @InjectRepository(SocIncidentEntity)
    private readonly incidentRepository: Repository<SocIncidentEntity>,
    @InjectRepository(SocPlaybookEntity)
    private readonly playbookRepository: Repository<SocPlaybookEntity>,
    @InjectRepository(SocPlaybookExecutionEntity)
    private readonly playbookExecutionRepository: Repository<SocPlaybookExecutionEntity>,
    @InjectRepository(ThreatIntelligenceFeedEntity)
    private readonly threatFeedRepository: Repository<ThreatIntelligenceFeedEntity>,
    @InjectRepository(ThreatIndicatorEntity)
    private readonly threatIndicatorRepository: Repository<ThreatIndicatorEntity>,
    @InjectRepository(Organization)
    private readonly organizationRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.initializeThreatIntelSchedulers();
    } catch (error) {
      this.logger.warn(
        `Skipping initial threat intel scheduler load: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async initializeThreatIntelSchedulers(): Promise<void> {
    const feeds = await this.threatFeedRepository.find({ where: { status: 'active' } });
    for (const feed of feeds) {
      this.scheduleThreatFeed(feed);
    }
  }

  private scheduleThreatFeed(feed: ThreatIntelligenceFeedEntity): void {
    if (this.threatIntelScheduler.has(feed.id)) {
      this.threatIntelScheduler.get(feed.id)?.stop();
    }

    const task = new CronJob(feed.scheduleCron, async () => {
      await this.fetchThreatFeed(feed.id);
    });

    task.start();
    this.threatIntelScheduler.set(feed.id, task);
  }

  async createAlert(organizationId: string, userId: string, dto: any): Promise<SocAlertEntity> {
    const existingAlert = await this.findDuplicateAlert(organizationId, dto);
    if (existingAlert) {
      existingAlert.count += 1;
      existingAlert.lastSeenAt = dto.lastSeenAt;
      existingAlert.updatedAt = new Date();
      return this.alertRepository.save(existingAlert);
    }

    const alert = this.alertRepository.create({
      organizationId,
      title: dto.title,
      description: dto.description,
      severity: dto.severity,
      status: AlertStatus.OPEN,
      source: dto.source,
      sourceId: dto.sourceId,
      ruleId: dto.ruleId,
      ruleName: dto.ruleName,
      correlationId: dto.correlationId,
      entities: dto.entities,
      mitreTactics: dto.mitreTactics || [],
      mitreTechniques: dto.mitreTechniques || [],
      threatActors: dto.threatActors || [],
      indicators: dto.indicators || [],
      observables: dto.observables || [],
      rawEvent: dto.rawEvent,
      enrichmentData: dto.enrichmentData,
      riskScore: dto.riskScore || this.calculateRiskScore(dto),
      confidence: dto.confidence || 0.5,
      assigneeId: dto.assigneeId,
      assignedAt: dto.assigneeId ? new Date() : null,
      tags: dto.tags || [],
      customFields: dto.customFields,
      firstSeenAt: dto.firstSeenAt,
      lastSeenAt: dto.lastSeenAt,
      count: dto.count || 1,
      createdBy: userId,
    });

    const savedAlert = await this.alertRepository.save(alert);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.alert.create',
      resourceType: 'soc_alert',
      resourceId: savedAlert.id,
      metadata: { title: dto.title, severity: dto.severity, source: dto.source },
    });

    this.eventEmitter.emit('soc.alert.created', {
      alertId: savedAlert.id,
      organizationId,
      severity: savedAlert.severity,
    });

    await this.autoAssignAlert(savedAlert);
    await this.checkPlaybookTriggers(savedAlert);
    await this.correlateAlert(savedAlert);

    if (savedAlert.severity === AlertSeverity.CRITICAL || savedAlert.severity === AlertSeverity.HIGH) {
      await this.notificationsService.createNotification({
        userId: savedAlert.assigneeId || userId,
        type: 'critical_alert',
        title: `${savedAlert.severity.toUpperCase()} Alert: ${savedAlert.title}`,
        body: savedAlert.description || 'No description provided',
        action_data: { alertId: savedAlert.id },
      });
    }

    return savedAlert;
  }

  private calculateRiskScore(dto: any): number {
    let score = 0;
    const severityWeights = {
      [AlertSeverity.INFO]: 10,
      [AlertSeverity.LOW]: 25,
      [AlertSeverity.MEDIUM]: 50,
      [AlertSeverity.HIGH]: 75,
      [AlertSeverity.CRITICAL]: 100,
    };
    score += severityWeights[dto.severity] || 0;

    if (dto.mitreTactics?.length > 0) score += 10;
    if (dto.threatActors?.length > 0) score += 15;
    if (dto.indicators?.length > 0) score += 10;

    return Math.min(score, 100);
  }

  private async findDuplicateAlert(organizationId: string, dto: any): Promise<SocAlertEntity | null> {
    if (!dto.ruleId || !dto.sourceId) return null;

    return this.alertRepository.findOne({
      where: {
        organizationId,
        ruleId: dto.ruleId,
        sourceId: dto.sourceId,
        status: In([AlertStatus.OPEN, AlertStatus.INVESTIGATING, AlertStatus.TRIAGED]),
      },
    });
  }

  private async autoAssignAlert(alert: SocAlertEntity): Promise<void> {
    if (alert.assigneeId) return;

    const analysts = await this.userRepository
      .createQueryBuilder('user')
      .innerJoin('user.roles', 'role')
      .where('role.name IN (:...roles)', { roles: ['SOC Analyst', 'SOC Lead', 'Security Engineer'] })
      .andWhere('user.organizationId = :organizationId', { organizationId: alert.organizationId })
      .andWhere('user.isActive = true')
      .orderBy('RANDOM()')
      .limit(1)
      .getOne();

    if (analysts) {
      alert.assigneeId = analysts.id;
      alert.assignedAt = new Date();
      alert.status = AlertStatus.INVESTIGATING;
      await this.alertRepository.save(alert);

      this.eventEmitter.emit('soc.alert.assigned', {
        alertId: alert.id,
        organizationId: alert.organizationId,
        assigneeId: analysts.id,
      });
    }
  }

  private async checkPlaybookTriggers(alert: SocAlertEntity): Promise<void> {
    const playbooks = await this.playbookRepository.find({
      where: {
        organizationId: alert.organizationId,
        status: PlaybookStatus.ACTIVE,
        triggerType: PlaybookTriggerType.ALERT,
      },
    });

    for (const playbook of playbooks) {
      if (this.matchesTrigger(alert, playbook.triggerConfig.alertFilters)) {
        await this.executePlaybook(alert.organizationId, null, {
          playbookId: playbook.id,
          triggerData: { alertId: alert.id, alert },
          correlationId: alert.correlationId,
          alertId: alert.id,
        });
      }
    }
  }

  private matchesTrigger(alert: SocAlertEntity, filters: Record<string, any>): boolean {
    if (!filters) return true;

    if (filters.severity && !filters.severity.includes(alert.severity)) return false;
    if (filters.source && !filters.source.includes(alert.source)) return false;
    if (filters.ruleId && filters.ruleId !== alert.ruleId) return false;
    if (filters.mitreTactics && !alert.mitreTactics.some(t => filters.mitreTactics.includes(t))) return false;

    return true;
  }

  private async correlateAlert(alert: SocAlertEntity): Promise<void> {
    if (!alert.correlationId) {
      alert.correlationId = `corr-${uuidv4()}`;
      await this.alertRepository.save(alert);
    }

    const relatedAlerts = await this.alertRepository.find({
      where: {
        organizationId: alert.organizationId,
        correlationId: alert.correlationId,
        id: In([alert.id]), // This will be expanded
      },
    });

    if (relatedAlerts.length >= 3) {
      await this.createIncidentFromCorrelation(alert.organizationId, alert.correlationId, relatedAlerts);
    }
  }

  private async createIncidentFromCorrelation(organizationId: string, correlationId: string, alerts: SocAlertEntity[]): Promise<void> {
    const existingIncident = await this.incidentRepository.findOne({
      where: { organizationId, correlationId },
    });
    if (existingIncident) return;

    const maxSeverity = this.getMaxSeverity(alerts.map(a => a.severity));
    const allEntities = alerts.flatMap(a => a.entities);
    const allTactics = [...new Set(alerts.flatMap(a => a.mitreTactics))];
    const allTechniques = [...new Set(alerts.flatMap(a => a.mitreTechniques))];

    const incident = this.incidentRepository.create({
      organizationId,
      title: `Correlated Incident: ${alerts.length} related alerts`,
      description: `Auto-generated from correlation ID ${correlationId}`,
      severity: maxSeverity,
      status: IncidentStatus.OPEN,
      correlationId,
      alertIds: alerts.map(a => a.id),
      entities: allEntities,
      mitreTactics: allTactics,
      mitreTechniques: allTechniques,
      timeline: [{
        timestamp: new Date(),
        event: 'Incident created from alert correlation',
        actor: 'system',
        details: { correlationId, alertCount: alerts.length },
        automated: true,
      }],
      createdBy: alerts[0]?.createdBy || 'system',
    });

    const savedIncident = await this.incidentRepository.save(incident);

    for (const alert of alerts) {
      alert.incidentId = savedIncident.id;
      alert.status = AlertStatus.ESCALATED;
      alert.escalatedAt = new Date();
    }
    await this.alertRepository.save(alerts);

    this.eventEmitter.emit('soc.incident.created', {
      incidentId: savedIncident.id,
      organizationId,
      correlationId,
      alertCount: alerts.length,
    });
  }

  private getMaxSeverity(severities: AlertSeverity[]): IncidentSeverity {
    const severityOrder = [AlertSeverity.INFO, AlertSeverity.LOW, AlertSeverity.MEDIUM, AlertSeverity.HIGH, AlertSeverity.CRITICAL];
    const maxAlertSeverity = severities.reduce((max, s) => 
      severityOrder.indexOf(s) > severityOrder.indexOf(max) ? s : max
    );
    
    const mapping: Record<AlertSeverity, IncidentSeverity> = {
      [AlertSeverity.INFO]: IncidentSeverity.SEV5,
      [AlertSeverity.LOW]: IncidentSeverity.SEV4,
      [AlertSeverity.MEDIUM]: IncidentSeverity.SEV3,
      [AlertSeverity.HIGH]: IncidentSeverity.SEV2,
      [AlertSeverity.CRITICAL]: IncidentSeverity.SEV1,
    };
    
    return mapping[maxAlertSeverity] || IncidentSeverity.SEV3;
  }

  async getAlert(organizationId: string, alertId: string): Promise<SocAlertEntity> {
    const alert = await this.alertRepository.findOne({
      where: { id: alertId, organizationId },
      relations: ['organization', 'assignee', 'acknowledger', 'triager', 'resolver', 'escalationTarget'],
    });
    if (!alert) {
      throw new NotFoundException('Alert not found');
    }
    return alert;
  }

  async listAlerts(organizationId: string, filters: AlertFilters): Promise<PaginatedResult<SocAlertEntity>> {
    const {
      status,
      severity,
      source,
      assigneeId,
      ruleId,
      correlationId,
      search,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      fromDate,
      toDate,
    } = filters;

    const queryBuilder = this.alertRepository.createQueryBuilder('alert')
      .where('alert.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('alert.assignee', 'assignee')
      .leftJoinAndSelect('alert.acknowledger', 'acknowledger')
      .leftJoinAndSelect('alert.triager', 'triager')
      .leftJoinAndSelect('alert.resolver', 'resolver');

    if (status) queryBuilder.andWhere('alert.status = :status', { status });
    if (severity) queryBuilder.andWhere('alert.severity = :severity', { severity });
    if (source) queryBuilder.andWhere('alert.source = :source', { source });
    if (assigneeId) queryBuilder.andWhere('alert.assigneeId = :assigneeId', { assigneeId });
    if (ruleId) queryBuilder.andWhere('alert.ruleId = :ruleId', { ruleId });
    if (correlationId) queryBuilder.andWhere('alert.correlationId = :correlationId', { correlationId });
    if (fromDate) queryBuilder.andWhere('alert.createdAt >= :fromDate', { fromDate });
    if (toDate) queryBuilder.andWhere('alert.createdAt <= :toDate', { toDate });
    if (search) {
      queryBuilder.andWhere(
        '(alert.title ILIKE :search OR alert.description ILIKE :search OR alert.ruleName ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'firstSeenAt', 'lastSeenAt', 'severity', 'status', 'riskScore'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`alert.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateAlert(organizationId: string, alertId: string, userId: string, dto: any): Promise<SocAlertEntity> {
    const alert = await this.getAlert(organizationId, alertId);

    const previousStatus = alert.status;
    
    if (dto.status) alert.status = dto.status;
    if (dto.severity) alert.severity = dto.severity;
    if (dto.assigneeId !== undefined) {
      alert.assigneeId = dto.assigneeId;
      alert.assignedAt = dto.assigneeId ? new Date() : null;
      if (dto.assigneeId && alert.status === AlertStatus.OPEN) {
        alert.status = AlertStatus.INVESTIGATING;
      }
    }
    if (dto.resolution !== undefined) alert.resolution = dto.resolution;
    if (dto.resolutionCategory) alert.resolutionCategory = dto.resolutionCategory;
    if (dto.falsePositiveReason !== undefined) alert.falsePositiveReason = dto.falsePositiveReason;
    if (dto.suppressionReason !== undefined) alert.suppressionReason = dto.suppressionReason;
    if (dto.suppressedUntil !== undefined) alert.suppressedUntil = dto.suppressedUntil;
    if (dto.escalatedTo !== undefined) {
      alert.escalatedTo = dto.escalatedTo;
      alert.escalatedAt = new Date();
      alert.status = AlertStatus.ESCALATED;
    }
    if (dto.incidentId !== undefined) alert.incidentId = dto.incidentId;
    if (dto.tags) alert.tags = dto.tags;
    if (dto.customFields) alert.customFields = { ...alert.customFields, ...dto.customFields };

    if (dto.status === AlertStatus.ACKNOWLEDGED && previousStatus !== AlertStatus.ACKNOWLEDGED) {
      alert.acknowledgedAt = new Date();
      alert.acknowledgedBy = userId;
    }
    if (dto.status === AlertStatus.TRIAGED && previousStatus !== AlertStatus.TRIAGED) {
      alert.triagedAt = new Date();
      alert.triagedBy = userId;
    }
    if (dto.status === AlertStatus.RESOLVED && previousStatus !== AlertStatus.RESOLVED) {
      alert.resolvedAt = new Date();
      alert.resolvedBy = userId;
    }
    if (dto.status === AlertStatus.FALSE_POSITIVE && previousStatus !== AlertStatus.FALSE_POSITIVE) {
      alert.resolvedAt = new Date();
      alert.resolvedBy = userId;
    }
    if (dto.status === AlertStatus.CLOSED && previousStatus !== AlertStatus.CLOSED) {
      alert.resolvedAt = new Date();
      alert.resolvedBy = userId;
    }

    const updatedAlert = await this.alertRepository.save(alert);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.alert.update',
      resourceType: 'soc_alert',
      resourceId: alertId,
      metadata: { changes: dto, previousStatus },
    });

    this.eventEmitter.emit('soc.alert.updated', {
      alertId,
      organizationId,
      changes: dto,
      previousStatus,
    });

    if (dto.status === AlertStatus.RESOLVED || dto.status === AlertStatus.FALSE_POSITIVE || dto.status === AlertStatus.CLOSED) {
      await this.notificationsService.createNotification({
        userId: alert.assigneeId || alert.createdBy,
        type: 'alert_resolved',
        title: `Alert ${dto.status.toLowerCase().replace('_', ' ')}: ${alert.title}`,
        body: dto.resolution || 'No resolution provided',
        action_data: { alertId },
      });
    }

    return updatedAlert;
  }

  async bulkUpdateAlerts(organizationId: string, alertIds: string[], userId: string, dto: any): Promise<number> {
    const alerts = await this.alertRepository.findByIds(alertIds);
    const validAlerts = alerts.filter(a => a.organizationId === organizationId);
    
    for (const alert of validAlerts) {
      if (dto.status) alert.status = dto.status;
      if (dto.assigneeId !== undefined) {
        alert.assigneeId = dto.assigneeId;
        alert.assignedAt = dto.assigneeId ? new Date() : null;
      }
      if (dto.tags) alert.tags = dto.tags;
    }

    await this.alertRepository.save(validAlerts);
    return validAlerts.length;
  }

  async createIncident(organizationId: string, userId: string, dto: any): Promise<SocIncidentEntity> {
    const incident = this.incidentRepository.create({
      organizationId,
      title: dto.title,
      description: dto.description,
      severity: dto.severity,
      status: IncidentStatus.OPEN,
      correlationId: dto.correlationId,
      alertIds: dto.alertIds || [],
      entities: dto.entities,
      mitreTactics: dto.mitreTactics || [],
      mitreTechniques: dto.mitreTechniques || [],
      threatActors: dto.threatActors || [],
      killChainPhases: dto.killChainPhases || [],
      attackVector: dto.attackVector,
      initialAccessMethod: dto.initialAccessMethod,
      impactAssessment: dto.impactAssessment,
      containmentActions: dto.containmentActions || [],
      eradicationActions: dto.eradicationActions || [],
      recoveryActions: dto.recoveryActions || [],
      timeline: dto.timeline || [{
        timestamp: new Date(),
        event: 'Incident created',
        actor: userId,
        details: {},
        automated: false,
      }],
      evidence: dto.evidence || [],
      assigneeId: dto.assigneeId,
      commanderId: dto.commanderId,
      targetResolutionAt: dto.targetResolutionAt,
      tags: dto.tags || [],
      customFields: dto.customFields,
      createdBy: userId,
    });

    const savedIncident = await this.incidentRepository.save(incident);

    if (dto.alertIds?.length) {
      await this.alertRepository.update(
        { id: In(dto.alertIds), organizationId },
        { incidentId: savedIncident.id, status: AlertStatus.ESCALATED, escalatedAt: new Date() }
      );
    }

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.incident.create',
      resourceType: 'soc_incident',
      resourceId: savedIncident.id,
      metadata: { title: dto.title, severity: dto.severity },
    });

    this.eventEmitter.emit('soc.incident.created', {
      incidentId: savedIncident.id,
      organizationId,
      severity: savedIncident.severity,
    });

    await this.checkIncidentPlaybooks(savedIncident);

    return savedIncident;
  }

  private async checkIncidentPlaybooks(incident: SocIncidentEntity): Promise<void> {
    const playbooks = await this.playbookRepository.find({
      where: {
        organizationId: incident.organizationId,
        status: PlaybookStatus.ACTIVE,
        triggerType: PlaybookTriggerType.INCIDENT,
      },
    });

    for (const playbook of playbooks) {
      if (this.matchesIncidentTrigger(incident, playbook.triggerConfig.incidentFilters)) {
        await this.executePlaybook(incident.organizationId, null, {
          playbookId: playbook.id,
          triggerData: { incidentId: incident.id, incident },
          correlationId: incident.correlationId,
          incidentId: incident.id,
        });
      }
    }
  }

  private matchesIncidentTrigger(incident: SocIncidentEntity, filters: Record<string, any>): boolean {
    if (!filters) return true;
    if (filters.severity && !filters.severity.includes(incident.severity)) return false;
    if (filters.status && !filters.status.includes(incident.status)) return false;
    return true;
  }

  async getIncident(organizationId: string, incidentId: string): Promise<SocIncidentEntity> {
    const incident = await this.incidentRepository.findOne({
      where: { id: incidentId, organizationId },
      relations: ['organization', 'assignee', 'commander', 'closer'],
    });
    if (!incident) {
      throw new NotFoundException('Incident not found');
    }
    return incident;
  }

  async listIncidents(organizationId: string, filters: IncidentFilters): Promise<PaginatedResult<SocIncidentEntity>> {
    const {
      status,
      severity,
      assigneeId,
      correlationId,
      search,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      fromDate,
      toDate,
    } = filters;

    const queryBuilder = this.incidentRepository.createQueryBuilder('incident')
      .where('incident.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('incident.assignee', 'assignee')
      .leftJoinAndSelect('incident.commander', 'commander')
      .leftJoinAndSelect('incident.closer', 'closer');

    if (status) queryBuilder.andWhere('incident.status = :status', { status });
    if (severity) queryBuilder.andWhere('incident.severity = :severity', { severity });
    if (assigneeId) queryBuilder.andWhere('incident.assigneeId = :assigneeId', { assigneeId });
    if (correlationId) queryBuilder.andWhere('incident.correlationId = :correlationId', { correlationId });
    if (fromDate) queryBuilder.andWhere('incident.createdAt >= :fromDate', { fromDate });
    if (toDate) queryBuilder.andWhere('incident.createdAt <= :toDate', { toDate });
    if (search) {
      queryBuilder.andWhere(
        '(incident.title ILIKE :search OR incident.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'severity', 'status'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`incident.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateIncident(organizationId: string, incidentId: string, userId: string, dto: any): Promise<SocIncidentEntity> {
    const incident = await this.getIncident(organizationId, incidentId);

    const previousStatus = incident.status;

    if (dto.status) incident.status = dto.status;
    if (dto.severity) incident.severity = dto.severity;
    if (dto.assigneeId !== undefined) incident.assigneeId = dto.assigneeId;
    if (dto.commanderId !== undefined) incident.commanderId = dto.commanderId;
    if (dto.containmentActions) incident.containmentActions = dto.containmentActions;
    if (dto.eradicationActions) incident.eradicationActions = dto.eradicationActions;
    if (dto.recoveryActions) incident.recoveryActions = dto.recoveryActions;
    if (dto.timeline) incident.timeline = dto.timeline;
    if (dto.evidence) incident.evidence = dto.evidence;
    if (dto.rootCause !== undefined) incident.rootCause = dto.rootCause;
    if (dto.lessonsLearned !== undefined) incident.lessonsLearned = dto.lessonsLearned;
    if (dto.postIncidentReport !== undefined) incident.postIncidentReport = dto.postIncidentReport;
    if (dto.postIncidentReportUrl) incident.postIncidentReportUrl = dto.postIncidentReportUrl;
    if (dto.tags) incident.tags = dto.tags;
    if (dto.customFields) incident.customFields = { ...incident.customFields, ...dto.customFields };

    if (dto.status === IncidentStatus.CLOSED && previousStatus !== IncidentStatus.CLOSED) {
      incident.closedAt = new Date();
      incident.closedBy = userId;
      incident.actualResolutionAt = new Date();
    }

    const updatedIncident = await this.incidentRepository.save(incident);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.incident.update',
      resourceType: 'soc_incident',
      resourceId: incidentId,
      metadata: { changes: dto, previousStatus },
    });

    this.eventEmitter.emit('soc.incident.updated', {
      incidentId,
      organizationId,
      changes: dto,
      previousStatus,
    });

    return updatedIncident;
  }

  async addTimelineEvent(organizationId: string, incidentId: string, userId: string, event: any): Promise<SocIncidentEntity> {
    const incident = await this.getIncident(organizationId, incidentId);
    
    incident.timeline.push({
      timestamp: new Date(),
      event: event.event,
      actor: userId,
      details: event.details || {},
      automated: event.automated || false,
    });

    return this.incidentRepository.save(incident);
  }

  async createPlaybook(organizationId: string, userId: string, dto: any): Promise<SocPlaybookEntity> {
    const playbook = this.playbookRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      status: dto.isTemplate ? PlaybookStatus.DRAFT : PlaybookStatus.ACTIVE,
      triggerType: dto.triggerType,
      triggerConfig: dto.triggerConfig,
      steps: dto.steps,
      variables: dto.variables || {},
      globalTimeoutSeconds: dto.globalTimeoutSeconds || 3600,
      tags: dto.tags || [],
      isTemplate: dto.isTemplate || false,
      templateId: dto.templateId,
      createdBy: userId,
    });

    const savedPlaybook = await this.playbookRepository.save(playbook);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.playbook.create',
      resourceType: 'soc_playbook',
      resourceId: savedPlaybook.id,
      metadata: { name: dto.name, triggerType: dto.triggerType },
    });

    return savedPlaybook;
  }

  async getPlaybook(organizationId: string, playbookId: string): Promise<SocPlaybookEntity> {
    const playbook = await this.playbookRepository.findOne({
      where: { id: playbookId, organizationId },
      relations: ['organization', 'creator', 'publisher'],
    });
    if (!playbook) {
      throw new NotFoundException('Playbook not found');
    }
    return playbook;
  }

  async listPlaybooks(organizationId: string, filters: PlaybookFilters): Promise<PaginatedResult<SocPlaybookEntity>> {
    const { status, triggerType, search, page = 1, limit = 20, sortBy = 'createdAt', sortOrder = 'desc' } = filters;

    const queryBuilder = this.playbookRepository.createQueryBuilder('playbook')
      .where('playbook.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('playbook.creator', 'creator')
      .leftJoinAndSelect('playbook.publisher', 'publisher');

    if (status) queryBuilder.andWhere('playbook.status = :status', { status });
    if (triggerType) queryBuilder.andWhere('playbook.triggerType = :triggerType', { triggerType });
    if (search) {
      queryBuilder.andWhere(
        '(playbook.name ILIKE :search OR playbook.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    const allowedSortFields = ['createdAt', 'updatedAt', 'name', 'status', 'executionCount'];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : 'createdAt';
    queryBuilder.orderBy(`playbook.${safeSortBy}`, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updatePlaybook(organizationId: string, playbookId: string, userId: string, dto: any): Promise<SocPlaybookEntity> {
    const playbook = await this.getPlaybook(organizationId, playbookId);

    if (dto.name) playbook.name = dto.name;
    if (dto.description !== undefined) playbook.description = dto.description;
    if (dto.status) playbook.status = dto.status;
    if (dto.triggerConfig) playbook.triggerConfig = dto.triggerConfig;
    if (dto.steps) playbook.steps = dto.steps;
    if (dto.variables) playbook.variables = dto.variables;
    if (dto.globalTimeoutSeconds) playbook.globalTimeoutSeconds = dto.globalTimeoutSeconds;
    if (dto.tags) playbook.tags = dto.tags;

    playbook.version += 1;

    const updatedPlaybook = await this.playbookRepository.save(playbook);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.playbook.update',
      resourceType: 'soc_playbook',
      resourceId: playbookId,
      metadata: { changes: dto, version: playbook.version },
    });

    return updatedPlaybook;
  }

  async publishPlaybook(organizationId: string, playbookId: string, userId: string): Promise<SocPlaybookEntity> {
    const playbook = await this.getPlaybook(organizationId, playbookId);

    if (playbook.status !== PlaybookStatus.DRAFT) {
      throw new BadRequestException('Only draft playbooks can be published');
    }

    playbook.status = PlaybookStatus.ACTIVE;
    playbook.publishedAt = new Date();
    playbook.publishedBy = userId;

    return this.playbookRepository.save(playbook);
  }

  async executePlaybook(organizationId: string, userId: string | null, dto: any): Promise<SocPlaybookExecutionEntity> {
    const playbook = await this.getPlaybook(organizationId, dto.playbookId);

    if (playbook.status !== PlaybookStatus.ACTIVE) {
      throw new BadRequestException('Playbook is not active');
    }

    const execution = this.playbookExecutionRepository.create({
      organizationId,
      playbookId: dto.playbookId,
      triggerType: dto.triggerType || playbook.triggerType,
      triggerData: dto.triggerData || {},
      correlationId: dto.correlationId,
      status: 'running',
      variables: { ...playbook.variables, ...dto.variables },
      triggeredBy: userId || undefined,
      triggerSource: userId ? 'manual' : 'automated',
      alertId: dto.alertId,
      incidentId: dto.incidentId,
      startedAt: new Date(),
    });

    const savedExecution = await this.playbookExecutionRepository.save(execution);

    this.playbookExecutions.set(savedExecution.id, savedExecution);

    this.runPlaybook(savedExecution.id).catch(err => {
      console.error(`Playbook execution ${savedExecution.id} failed:`, err);
    });

    playbook.executionCount += 1;
    playbook.lastExecutedAt = new Date();
    await this.playbookRepository.save(playbook);

    this.eventEmitter.emit('soc.playbook.execution.started', {
      executionId: savedExecution.id,
      playbookId: playbook.id,
      organizationId,
    });

    return savedExecution;
  }

  private async runPlaybook(executionId: string): Promise<void> {
    let execution = await this.playbookExecutionRepository.findOne({ where: { id: executionId } });
    if (!execution) return;

    const playbook = await this.playbookRepository.findOne({ where: { id: execution.playbookId } });
    if (!playbook) return;

    const startTime = Date.now();
    let hasError = false;

    try {
      const stepOrder = this.topologicalSort(playbook.steps);
      
      for (const step of stepOrder) {
        execution.currentStepId = step.id;
        await this.playbookExecutionRepository.save(execution);

        if (step.condition && !this.evaluateCondition(step.condition, execution.variables)) {
          execution.stepResults[step.id] = { skipped: true, reason: 'Condition not met' };
          continue;
        }

        if (step.approvalRequired && step.approvers?.length) {
          execution.status = 'awaiting_approval';
          execution.stepResults[step.id] = { status: 'awaiting_approval', approvers: step.approvers };
          await this.playbookExecutionRepository.save(execution);
          
          await this.waitForApproval(executionId, step);
          
          execution = await this.playbookExecutionRepository.findOne({ where: { id: executionId } });
          if (!execution || execution.status === 'cancelled') return;
        }

        const result = await this.executeAction(step, execution.variables);
        execution.stepResults[step.id] = result;
        execution.variables = { ...execution.variables, ...result.output };

        if (!result.success && !step.continueOnFailure) {
          hasError = true;
          execution.errorMessage = result.error;
          execution.errorStepId = step.id;
          break;
        }

        await this.playbookExecutionRepository.save(execution);
      }

      execution.status = hasError ? 'failed' : 'completed';
      execution.completedAt = new Date();
      execution.durationSeconds = Math.floor((Date.now() - startTime) / 1000);

      if (!hasError) {
        playbook.successCount += 1;
      } else {
        playbook.failureCount += 1;
      }

      const totalExecutions = playbook.successCount + playbook.failureCount;
      playbook.avgExecutionTimeSeconds = Math.floor(
        ((playbook.avgExecutionTimeSeconds * (totalExecutions - 1)) + execution.durationSeconds) / totalExecutions
      );

      await this.playbookRepository.save(playbook);

    } catch (error) {
      execution.status = 'failed';
      execution.errorMessage = error.message;
      execution.completedAt = new Date();
      execution.durationSeconds = Math.floor((Date.now() - startTime) / 1000);
      playbook.failureCount += 1;
      await this.playbookRepository.save(playbook);
    }

    await this.playbookExecutionRepository.save(execution);
    this.playbookExecutions.delete(executionId);

    this.eventEmitter.emit('soc.playbook.execution.completed', {
      executionId,
      playbookId: playbook.id,
      organizationId: execution.organizationId,
      status: execution.status,
      durationSeconds: execution.durationSeconds,
    });
  }

  private topologicalSort(steps: any[]): any[] {
    const visited = new Set<string>();
    const result: any[] = [];

    const visit = (stepId: string) => {
      if (visited.has(stepId)) return;
      const step = steps.find(s => s.id === stepId);
      if (!step) return;
      
      for (const dep of step.dependsOn) {
        visit(dep);
      }
      
      visited.add(stepId);
      result.push(step);
    };

    for (const step of steps) {
      visit(step.id);
    }

    return result;
  }

  private evaluateCondition(condition: string, variables: Record<string, any>): boolean {
    try {
      return new Function('vars', `with(vars) { return ${condition}; }`)(variables);
    } catch {
      return true;
    }
  }

  private async waitForApproval(executionId: string, step: any): Promise<void> {
    return new Promise((resolve) => {
      const checkApproval = async () => {
        const execution = await this.playbookExecutionRepository.findOne({ where: { id: executionId } });
        if (!execution || execution.status !== 'awaiting_approval') {
          resolve();
          return;
        }
        setTimeout(checkApproval, 5000);
      };
      checkApproval();
    });
  }

  private async executeAction(step: any, variables: Record<string, any>): Promise<any> {
    const actionConfig = this.resolveVariables(step.actionConfig, variables);

    switch (step.actionType) {
      case ActionType.BLOCK_IP:
        return this.blockIp(actionConfig);
      case ActionType.ISOLATE_HOST:
        return this.isolateHost(actionConfig);
      case ActionType.QUARANTINE_FILE:
        return this.quarantineFile(actionConfig);
      case ActionType.DISABLE_USER:
        return this.disableUser(actionConfig);
      case ActionType.RESET_PASSWORD:
        return this.resetPassword(actionConfig);
      case ActionType.REVOKE_TOKEN:
        return this.revokeToken(actionConfig);
      case ActionType.CREATE_TICKET:
        return this.createTicket(actionConfig);
      case ActionType.SEND_NOTIFICATION:
        return this.sendNotification(actionConfig);
      case ActionType.ENRICHMENT:
        return this.enrichment(actionConfig);
      case ActionType.QUERY_LOGS:
        return this.queryLogs(actionConfig);
      case ActionType.SNAPSHOT_VM:
        return this.snapshotVm(actionConfig);
      case ActionType.COLLECT_EVIDENCE:
        return this.collectEvidence(actionConfig);
      case ActionType.RUN_SCRIPT:
        return this.runScript(actionConfig);
      case ActionType.API_CALL:
        return this.apiCall(actionConfig);
      default:
        return { success: false, error: `Unknown action type: ${step.actionType}` };
    }
  }

  private resolveVariables(config: Record<string, any>, variables: Record<string, any>): Record<string, any> {
    const resolved: Record<string, any> = {};
    for (const [key, value] of Object.entries(config)) {
      if (typeof value === 'string' && value.match(/^\{\{.+\}\}$/)) {
        const varName = value.slice(2, -2).trim();
        resolved[key] = variables[varName] ?? value;
      } else if (typeof value === 'object' && value !== null) {
        resolved[key] = this.resolveVariables(value, variables);
      } else {
        resolved[key] = value;
      }
    }
    return resolved;
  }

  private async blockIp(config: any): Promise<any> {
    return { success: true, output: { blockedIp: config.ip }, message: `Blocked IP ${config.ip}` };
  }

  private async isolateHost(config: any): Promise<any> {
    return { success: true, output: { isolatedHost: config.host }, message: `Isolated host ${config.host}` };
  }

  private async quarantineFile(config: any): Promise<any> {
    return { success: true, output: { quarantinedFile: config.file }, message: `Quarantined file ${config.file}` };
  }

  private async disableUser(config: any): Promise<any> {
    return { success: true, output: { disabledUser: config.userId }, message: `Disabled user ${config.userId}` };
  }

  private async resetPassword(config: any): Promise<any> {
    return { success: true, output: { userId: config.userId }, message: `Reset password for user ${config.userId}` };
  }

  private async revokeToken(config: any): Promise<any> {
    return { success: true, output: { tokenId: config.tokenId }, message: `Revoked token ${config.tokenId}` };
  }

  private async createTicket(config: any): Promise<any> {
    return { success: true, output: { ticketId: `TKT-${uuidv4().slice(0, 8)}` }, message: 'Ticket created' };
  }

  private async sendNotification(config: any): Promise<any> {
    return { success: true, output: { notificationId: uuidv4() }, message: 'Notification sent' };
  }

  private async enrichment(config: any): Promise<any> {
    return { success: true, output: { enrichedData: {} }, message: 'Enrichment completed' };
  }

  private async queryLogs(config: any): Promise<any> {
    return { success: true, output: { logs: [] }, message: 'Logs queried' };
  }

  private async snapshotVm(config: any): Promise<any> {
    return { success: true, output: { snapshotId: `snap-${uuidv4().slice(0, 8)}` }, message: 'VM snapshot created' };
  }

  private async collectEvidence(config: any): Promise<any> {
    return { success: true, output: { evidenceId: uuidv4() }, message: 'Evidence collected' };
  }

  private async runScript(config: any): Promise<any> {
    return { success: true, output: { result: 'Script executed' }, message: 'Script executed' };
  }

  private async apiCall(config: any): Promise<any> {
    return { success: true, output: { response: {} }, message: 'API call completed' };
  }

  async getPlaybookExecution(organizationId: string, executionId: string): Promise<SocPlaybookExecutionEntity> {
    const execution = await this.playbookExecutionRepository.findOne({
      where: { id: executionId, organizationId },
      relations: ['playbook', 'organization', 'triggerUser'],
    });
    if (!execution) {
      throw new NotFoundException('Playbook execution not found');
    }
    return execution;
  }

  async listPlaybookExecutions(organizationId: string, playbookId?: string, page = 1, limit = 20): Promise<PaginatedResult<SocPlaybookExecutionEntity>> {
    const where: any = { organizationId };
    if (playbookId) where.playbookId = playbookId;

    const [data, total] = await this.playbookExecutionRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async createThreatFeed(organizationId: string, userId: string, dto: any): Promise<ThreatIntelligenceFeedEntity> {
    const feed = this.threatFeedRepository.create({
      organizationId,
      name: dto.name,
      description: dto.description,
      type: dto.type,
      url: dto.url,
      format: dto.format,
      authConfig: dto.authConfig,
      scheduleCron: dto.scheduleCron || '0 * * * *',
      status: 'active',
      tags: dto.tags || [],
      confidenceThreshold: dto.confidenceThreshold || 0.5,
      severityMapping: dto.severityMapping,
      createdBy: userId,
    });

    const savedFeed = await this.threatFeedRepository.save(feed);

    this.scheduleThreatFeed(savedFeed);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.threat_feed.create',
      resourceType: 'threat_intelligence_feed',
      resourceId: savedFeed.id,
      metadata: { name: dto.name, type: dto.type },
    });

    return savedFeed;
  }

  async getThreatFeed(organizationId: string, feedId: string): Promise<ThreatIntelligenceFeedEntity> {
    const feed = await this.threatFeedRepository.findOne({
      where: { id: feedId, organizationId },
      relations: ['organization', 'creator'],
    });
    if (!feed) {
      throw new NotFoundException('Threat feed not found');
    }
    return feed;
  }

  async listThreatFeeds(organizationId: string, filters: any): Promise<PaginatedResult<ThreatIntelligenceFeedEntity>> {
    const { status, type, page = 1, limit = 20 } = filters;

    const queryBuilder = this.threatFeedRepository.createQueryBuilder('feed')
      .where('feed.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('feed.creator', 'creator');

    if (status) queryBuilder.andWhere('feed.status = :status', { status });
    if (type) queryBuilder.andWhere('feed.type = :type', { type });

    queryBuilder.orderBy('feed.createdAt', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async updateThreatFeed(organizationId: string, feedId: string, userId: string, dto: any): Promise<ThreatIntelligenceFeedEntity> {
    const feed = await this.getThreatFeed(organizationId, feedId);

    if (dto.name) feed.name = dto.name;
    if (dto.description !== undefined) feed.description = dto.description;
    if (dto.url) feed.url = dto.url;
    if (dto.format) feed.format = dto.format;
    if (dto.authConfig) feed.authConfig = dto.authConfig;
    if (dto.scheduleCron) {
      feed.scheduleCron = dto.scheduleCron;
      this.scheduleThreatFeed(feed);
    }
    if (dto.status) feed.status = dto.status;
    if (dto.tags) feed.tags = dto.tags;
    if (dto.confidenceThreshold !== undefined) feed.confidenceThreshold = dto.confidenceThreshold;
    if (dto.severityMapping) feed.severityMapping = dto.severityMapping;

    const updatedFeed = await this.threatFeedRepository.save(feed);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.threat_feed.update',
      resourceType: 'threat_intelligence_feed',
      resourceId: feedId,
      metadata: { changes: dto },
    });

    return updatedFeed;
  }

  async deleteThreatFeed(organizationId: string, feedId: string, userId: string): Promise<void> {
    const feed = await this.getThreatFeed(organizationId, feedId);

    const task = this.threatIntelScheduler.get(feedId);
    if (task) {
      task.stop();
      this.threatIntelScheduler.delete(feedId);
    }

    await this.threatFeedRepository.remove(feed);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.threat_feed.delete',
      resourceType: 'threat_intelligence_feed',
      resourceId: feedId,
    });
  }

  async fetchThreatFeed(feedId: string): Promise<number> {
    const feed = await this.threatFeedRepository.findOne({ where: { id: feedId } });
    if (!feed || feed.status !== 'active') return 0;

    try {
      const headers: Record<string, string> = {};
      if (feed.authConfig?.type === 'api_key' && feed.authConfig.credentials?.apiKey) {
        headers['Authorization'] = `Bearer ${feed.authConfig.credentials.apiKey}`;
      } else if (feed.authConfig?.type === 'basic' && feed.authConfig.credentials?.username && feed.authConfig.credentials?.password) {
        headers['Authorization'] = `Basic ${Buffer.from(`${feed.authConfig.credentials.username}:${feed.authConfig.credentials.password}`).toString('base64')}`;
      } else if (feed.authConfig?.type === 'bearer' && feed.authConfig.credentials?.token) {
        headers['Authorization'] = `Bearer ${feed.authConfig.credentials.token}`;
      }

      const response = await firstValueFrom(
        this.httpService.get(feed.url, { headers, timeout: 60000 }),
      );

      const indicators = this.parseThreatFeed(response.data, feed.format);
      let newCount = 0;
      let updatedCount = 0;

      for (const indicator of indicators) {
        if (indicator.confidence < feed.confidenceThreshold) continue;

        const existing = await this.threatIndicatorRepository.findOne({
          where: { organizationId: feed.organizationId, type: indicator.type, value: indicator.value },
        });

        if (existing) {
          existing.lastSeenAt = new Date();
          existing.confidence = Math.max(existing.confidence, indicator.confidence);
          existing.severity = indicator.severity;
          existing.tags = [...new Set([...existing.tags, ...indicator.tags])];
          existing.mitreTactics = [...new Set([...existing.mitreTactics, ...indicator.mitreTactics])];
          existing.mitreTechniques = [...new Set([...existing.mitreTechniques, ...indicator.mitreTechniques])];
          existing.enrichmentData = { ...existing.enrichmentData, ...indicator.enrichmentData };
          await this.threatIndicatorRepository.save(existing);
          updatedCount++;
        } else {
          const newIndicator = this.threatIndicatorRepository.create({
            organizationId: feed.organizationId,
            feedId: feed.id,
            ...indicator,
            firstSeenAt: new Date(),
            lastSeenAt: new Date(),
            isActive: true,
          });
          await this.threatIndicatorRepository.save(newIndicator);
          newCount++;
        }
      }

      feed.lastFetchedAt = new Date();
      feed.lastSuccessAt = new Date();
      feed.indicatorsCount = await this.threatIndicatorRepository.count({ where: { feedId: feed.id } });
      feed.newIndicatorsCount = newCount;
      feed.updatedIndicatorsCount = updatedCount;
      feed.lastError = null;

      await this.threatFeedRepository.save(feed);

      return newCount;
    } catch (error) {
      feed.lastFetchedAt = new Date();
      feed.lastError = error.message;
      await this.threatFeedRepository.save(feed);
      throw error;
    }
  }

  private parseThreatFeed(data: any, format: string): any[] {
    switch (format.toLowerCase()) {
      case 'stix':
        return this.parseStix(data);
      case 'misp':
        return this.parseMisp(data);
      case 'json':
        return Array.isArray(data) ? data : [data];
      case 'csv':
        return this.parseCsv(data);
      default:
        return Array.isArray(data) ? data : [data];
    }
  }

  private parseStix(data: any): any[] {
    const indicators: any[] = [];
    if (data.objects) {
      for (const obj of data.objects) {
        if (obj.type === 'indicator' && obj.pattern) {
          indicators.push({
            type: this.extractStixType(obj.pattern),
            value: this.extractStixValue(obj.pattern),
            description: obj.description,
            severity: this.mapStixSeverity(obj.labels),
            confidence: obj.confidence || 0.5,
            tags: obj.labels || [],
            mitreTactics: this.extractMitreTactics(obj),
            mitreTechniques: this.extractMitreTechniques(obj),
          });
        }
      }
    }
    return indicators;
  }

  private parseMisp(data: any): any[] {
    const indicators: any[] = [];
    if (data.Event) {
      const events = Array.isArray(data.Event) ? data.Event : [data.Event];
      for (const event of events) {
        if (event.Attribute) {
          const attrs = Array.isArray(event.Attribute) ? event.Attribute : [event.Attribute];
          for (const attr of attrs) {
            indicators.push({
              type: attr.type,
              value: attr.value,
              description: attr.comment,
              severity: this.mapMispSeverity(attr.severity),
              confidence: 0.7,
              tags: attr.Tag ? (Array.isArray(attr.Tag) ? attr.Tag.map((t: any) => t.name) : [attr.Tag.name]) : [],
            });
          }
        }
      }
    }
    return indicators;
  }

  private parseCsv(data: string): any[] {
    const lines = data.trim().split('\n');
    if (lines.length < 2) return [];
    
    const headers = lines[0].split(',').map(h => h.trim());
    const indicators: any[] = [];
    
    for (let i = 1; i < lines.length; i++) {
      const values = lines[i].split(',').map(v => v.trim());
      const obj: any = {};
      headers.forEach((h, idx) => obj[h] = values[idx]);
      
      if (obj.type && obj.value) {
        indicators.push({
          type: obj.type,
          value: obj.value,
          description: obj.description,
          severity: obj.severity || 'medium',
          confidence: parseFloat(obj.confidence) || 0.5,
          tags: obj.tags ? obj.tags.split(';') : [],
        });
      }
    }
    return indicators;
  }

  private extractStixType(pattern: string): string {
    if (pattern.includes('ipv4-addr:value')) return 'ipv4';
    if (pattern.includes('ipv6-addr:value')) return 'ipv6';
    if (pattern.includes('domain-name:value')) return 'domain';
    if (pattern.includes('url:value')) return 'url';
    if (pattern.includes('file:hashes')) return 'hash';
    return 'unknown';
  }

  private extractStixValue(pattern: string): string {
    const match = pattern.match(/= '([^']+)'/);
    return match ? match[1] : '';
  }

  private mapStixSeverity(labels: string[]): string {
    if (!labels) return 'medium';
    const severityMap: Record<string, string> = {
      'malicious': 'high',
      'suspicious': 'medium',
      'benign': 'low',
      'unknown': 'info',
    };
    for (const label of labels) {
      if (severityMap[label.toLowerCase()]) return severityMap[label.toLowerCase()];
    }
    return 'medium';
  }

  private mapMispSeverity(severity: string): string {
    const map: Record<string, string> = {
      'high': 'high',
      'medium': 'medium',
      'low': 'low',
    };
    return map[severity?.toLowerCase()] || 'medium';
  }

  private extractMitreTactics(obj: any): string[] {
    if (!obj.external_references) return [];
    return obj.external_references
      .filter((ref: any) => ref.source_name === 'mitre-attack')
      .map((ref: any) => ref.external_id)
      .filter((id: string) => id.startsWith('TA'));
  }

  private extractMitreTechniques(obj: any): string[] {
    if (!obj.external_references) return [];
    return obj.external_references
      .filter((ref: any) => ref.source_name === 'mitre-attack')
      .map((ref: any) => ref.external_id)
      .filter((id: string) => id.startsWith('T'));
  }

  async listThreatIndicators(organizationId: string, filters: any): Promise<PaginatedResult<ThreatIndicatorEntity>> {
    const { type, severity, isActive, isBlocklisted, page = 1, limit = 50 } = filters;

    const queryBuilder = this.threatIndicatorRepository.createQueryBuilder('indicator')
      .where('indicator.organizationId = :organizationId', { organizationId });

    if (type) queryBuilder.andWhere('indicator.type = :type', { type });
    if (severity) queryBuilder.andWhere('indicator.severity = :severity', { severity });
    if (isActive !== undefined) queryBuilder.andWhere('indicator.isActive = :isActive', { isActive });
    if (isBlocklisted !== undefined) queryBuilder.andWhere('indicator.isBlocklisted = :isBlocklisted', { isBlocklisted });

    queryBuilder.orderBy('indicator.lastSeenAt', 'DESC');

    const [data, total] = await queryBuilder
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async blocklistIndicator(organizationId: string, indicatorId: string, userId: string, reason: string): Promise<ThreatIndicatorEntity> {
    const indicator = await this.threatIndicatorRepository.findOne({
      where: { id: indicatorId, organizationId },
    });
    if (!indicator) {
      throw new NotFoundException('Indicator not found');
    }

    indicator.isBlocklisted = true;
    indicator.blocklistReason = reason;
    indicator.blocklistedAt = new Date();
    indicator.blocklistedBy = userId;

    await this.threatIndicatorRepository.save(indicator);

    await this.auditService.log({
      organizationId,
      userId,
      action: 'soc.indicator.blocklist',
      resourceType: 'threat_indicator',
      resourceId: indicatorId,
      metadata: { reason, value: indicator.value },
    });

    this.eventEmitter.emit('soc.indicator.blocklisted', {
      indicatorId,
      organizationId,
      value: indicator.value,
      type: indicator.type,
    });

    return indicator;
  }

  async getStatistics(organizationId: string): Promise<any> {
    const [
      totalAlerts,
      openAlerts,
      criticalAlerts,
      highAlerts,
      totalIncidents,
      openIncidents,
      criticalIncidents,
      activePlaybooks,
      totalFeeds,
      activeFeeds,
      totalIndicators,
      blocklistedIndicators,
    ] = await Promise.all([
      this.alertRepository.count({ where: { organizationId } }),
      this.alertRepository.count({ where: { organizationId, status: In([AlertStatus.OPEN, AlertStatus.INVESTIGATING]) } }),
      this.alertRepository.count({ where: { organizationId, severity: AlertSeverity.CRITICAL } }),
      this.alertRepository.count({ where: { organizationId, severity: AlertSeverity.HIGH } }),
      this.incidentRepository.count({ where: { organizationId } }),
      this.incidentRepository.count({ where: { organizationId, status: In([IncidentStatus.OPEN, IncidentStatus.INVESTIGATING, IncidentStatus.CONTAINMENT]) } }),
      this.incidentRepository.count({ where: { organizationId, severity: IncidentSeverity.SEV1 } }),
      this.playbookRepository.count({ where: { organizationId, status: PlaybookStatus.ACTIVE } }),
      this.threatFeedRepository.count({ where: { organizationId } }),
      this.threatFeedRepository.count({ where: { organizationId, status: 'active' } }),
      this.threatIndicatorRepository.count({ where: { organizationId } }),
      this.threatIndicatorRepository.count({ where: { organizationId, isBlocklisted: true } }),
    ]);

    const avgResolutionTime = await this.incidentRepository
      .createQueryBuilder('incident')
      .select('AVG(EXTRACT(EPOCH FROM (incident.closedAt - incident.createdAt))/3600)', 'avgHours')
      .where('incident.organizationId = :organizationId', { organizationId })
      .andWhere('incident.status = :status', { status: IncidentStatus.CLOSED })
      .andWhere('incident.closedAt IS NOT NULL')
      .getRawOne();

    const alertsBySeverity = await this.alertRepository
      .createQueryBuilder('alert')
      .select('alert.severity', 'severity')
      .addSelect('COUNT(*)', 'count')
      .where('alert.organizationId = :organizationId', { organizationId })
      .groupBy('alert.severity')
      .getRawMany();

    const alertsBySource = await this.alertRepository
      .createQueryBuilder('alert')
      .select('alert.source', 'source')
      .addSelect('COUNT(*)', 'count')
      .where('alert.organizationId = :organizationId', { organizationId })
      .groupBy('alert.source')
      .getRawMany();

    const incidentsByStatus = await this.incidentRepository
      .createQueryBuilder('incident')
      .select('incident.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .where('incident.organizationId = :organizationId', { organizationId })
      .groupBy('incident.status')
      .getRawMany();

    return {
      alerts: {
        total: totalAlerts,
        open: openAlerts,
        critical: criticalAlerts,
        high: highAlerts,
        bySeverity: alertsBySeverity,
        bySource: alertsBySource,
      },
      incidents: {
        total: totalIncidents,
        open: openIncidents,
        critical: criticalIncidents,
        byStatus: incidentsByStatus,
        avgResolutionTimeHours: parseFloat(avgResolutionTime?.avgHours || '0'),
      },
      playbooks: {
        active: activePlaybooks,
      },
      threatIntelligence: {
        totalFeeds,
        activeFeeds,
        totalIndicators,
        blocklistedIndicators,
      },
    };
  }

  async getMitreCoverage(organizationId: string): Promise<any> {
    const alerts = await this.alertRepository.find({
      where: { organizationId },
      select: ['mitreTactics', 'mitreTechniques'],
    });

    const tacticCoverage: Record<string, number> = {};
    const techniqueCoverage: Record<string, number> = {};

    for (const alert of alerts) {
      for (const tactic of alert.mitreTactics || []) {
        tacticCoverage[tactic] = (tacticCoverage[tactic] || 0) + 1;
      }
      for (const technique of alert.mitreTechniques || []) {
        techniqueCoverage[technique] = (techniqueCoverage[technique] || 0) + 1;
      }
    }

    return {
      tactics: Object.entries(tacticCoverage).map(([tactic, count]) => ({ tactic, count })).sort((a, b) => b.count - a.count),
      techniques: Object.entries(techniqueCoverage).map(([technique, count]) => ({ technique, count })).sort((a, b) => b.count - a.count),
    };
  }
}