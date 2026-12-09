import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { RealtimeAlert, RealtimeAlertType, RealtimeAlertSeverity, RealtimeAlertStatus, AlertContext, RunbookReference } from '../entities/realtime-alert.entity';
import { RealtimeMetric, AlertThreshold } from '../entities/realtime-metric.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface AlertRule {
  id: string;
  organizationId: string;
  name: string;
  description?: string;
  type: RealtimeAlertType;
  severity: RealtimeAlertSeverity;
  metricName: string;
  labels?: Record<string, string>;
  condition: 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq' | 'change_gt' | 'change_lt' | 'absent';
  threshold: number;
  durationMs?: number;
  evaluationIntervalMs: number;
  enabled: boolean;
  annotations?: Record<string, string>;
  runbook?: RunbookReference;
  notificationChannels?: string[];
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;
}

export interface NotificationChannel {
  id: string;
  organizationId: string;
  name: string;
  type: 'email' | 'slack' | 'webhook' | 'pagerduty' | 'opsgenie' | 'sms' | 'push';
  config: Record<string, any>;
  enabled: boolean;
  severityFilter?: RealtimeAlertSeverity[];
  createdAt: Date;
}

export interface Notification {
  id: string;
  alertId: string;
  channelId: string;
  status: 'pending' | 'sent' | 'failed' | 'delivered';
  sentAt?: Date;
  deliveredAt?: Date;
  error?: string;
  retryCount: number;
  maxRetries: number;
}

export interface AlertGroup {
  groupKey: string;
  alerts: RealtimeAlert[];
  firstAlertAt: Date;
  lastAlertAt: Date;
  count: number;
  status: 'active' | 'suppressed' | 'resolved';
}

@Injectable()
export class AlertingService implements OnModuleInit {
  private readonly logger = new Logger(AlertingService.name);
  private alertRules: Map<string, AlertRule> = new Map();
  private notificationChannels: Map<string, NotificationChannel> = new Map();
  private evaluationIntervals: Map<string, NodeJS.Timeout> = new Map();
  private activeGroups: Map<string, AlertGroup> = new Map();
  private flappingDetector: Map<string, { count: number; lastFired: Date }> = new Map();

  constructor(
    @InjectRepository(RealtimeAlert)
    private readonly alertRepo: Repository<RealtimeAlert>,
    @InjectRepository(RealtimeMetric)
    private readonly metricRepo: Repository<RealtimeMetric>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
  ) {}

  async onModuleInit() {
    try {
      await this.loadAlertRules();
      this.logger.log('AlertingService initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadAlertRules() {
    // Load from database in real implementation
    this.logger.debug('Loading alert rules...');
  }

  async createAlertRule(rule: Omit<AlertRule, 'id' | 'createdAt' | 'updatedAt'>): Promise<AlertRule> {
    const newRule: AlertRule = {
      ...rule,
      id: `rule_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.alertRules.set(newRule.id, newRule);
    this.startRuleEvaluation(newRule);

    this.logger.log(`Created alert rule: ${newRule.name} (${newRule.id})`);
    return newRule;
  }

  async updateAlertRule(ruleId: string, updates: Partial<AlertRule>): Promise<AlertRule | null> {
    const rule = this.alertRules.get(ruleId);
    if (!rule) return null;

    this.stopRuleEvaluation(ruleId);

    Object.assign(rule, updates, { updatedAt: new Date() });
    this.alertRules.set(ruleId, rule);

    if (rule.enabled) {
      this.startRuleEvaluation(rule);
    }

    return rule;
  }

  async deleteAlertRule(ruleId: string): Promise<void> {
    this.stopRuleEvaluation(ruleId);
    this.alertRules.delete(ruleId);
    this.logger.log(`Deleted alert rule: ${ruleId}`);
  }

  async getAlertRule(ruleId: string): Promise<AlertRule | null> {
    return this.alertRules.get(ruleId) || null;
  }

  async listAlertRules(organizationId: string, enabled?: boolean): Promise<AlertRule[]> {
    const rules = Array.from(this.alertRules.values()).filter(r => r.organizationId === organizationId);
    if (enabled !== undefined) {
      return rules.filter(r => r.enabled === enabled);
    }
    return rules;
  }

  private startRuleEvaluation(rule: AlertRule): void {
    if (this.evaluationIntervals.has(rule.id)) {
      this.stopRuleEvaluation(rule.id);
    }

    const interval = setInterval(async () => {
      await this.evaluateRule(rule);
    }, rule.evaluationIntervalMs);

    this.evaluationIntervals.set(rule.id, interval);
    this.logger.debug(`Started evaluation for rule ${rule.id} every ${rule.evaluationIntervalMs}ms`);
  }

  private stopRuleEvaluation(ruleId: string): void {
    const interval = this.evaluationIntervals.get(ruleId);
    if (interval) {
      clearInterval(interval);
      this.evaluationIntervals.delete(ruleId);
      this.logger.debug(`Stopped evaluation for rule ${ruleId}`);
    }
  }

  private async evaluateRule(rule: AlertRule): Promise<void> {
    try {
      const metrics = await this.getMetricsForRule(rule);
      if (metrics.length === 0) {
        if (rule.condition === 'absent') {
          await this.fireAlert(rule, null, 'Metric data absent');
        }
        return;
      }

      for (const metric of metrics) {
        const shouldFire = this.evaluateCondition(metric.value, rule.condition, rule.threshold);

        if (shouldFire) {
          const flapping = this.checkFlapping(rule, metric);
          if (!flapping) {
            await this.fireAlert(rule, metric, `Metric ${rule.metricName} ${rule.condition} ${rule.threshold}`);
          }
        } else {
          await this.resolveAlertsForRule(rule, metric);
        }
      }
    } catch (error) {
      this.logger.error(`Error evaluating rule ${rule.id}:`, error);
    }
  }

  private async getMetricsForRule(rule: AlertRule): Promise<RealtimeMetric[]> {
    const queryBuilder = this.metricRepo
      .createQueryBuilder('m')
      .where('m.organizationId = :organizationId', { organizationId: rule.organizationId })
      .andWhere('m.name = :name', { name: rule.metricName })
      .andWhere('m.status = :status', { status: 'active' });

    if (rule.labels) {
      for (const [key, value] of Object.entries(rule.labels)) {
        queryBuilder.andWhere(`m.labels->>'${key}' = :${key}`, { [key]: value });
      }
    }

    const durationMs = rule.durationMs || rule.evaluationIntervalMs;
    const since = new Date(Date.now() - durationMs);
    queryBuilder.andWhere('m.timestamp >= :since', { since });

    queryBuilder.orderBy('m.timestamp', 'DESC');

    return queryBuilder.getMany();
  }

  private evaluateCondition(value: number, condition: string, threshold: number): boolean {
    switch (condition) {
      case 'gt': return value > threshold;
      case 'gte': return value >= threshold;
      case 'lt': return value < threshold;
      case 'lte': return value <= threshold;
      case 'eq': return value === threshold;
      case 'neq': return value !== threshold;
      default: return false;
    }
  }

  private checkFlapping(rule: AlertRule, metric: RealtimeMetric): boolean {
    const key = `${rule.id}:${metric.id}`;
    const now = new Date();
    const detector = this.flappingDetector.get(key) || { count: 0, lastFired: new Date(0) };

    const timeSinceLastFire = now.getTime() - detector.lastFired.getTime();
    if (timeSinceLastFire < 300000) { // 5 minutes
      detector.count++;
      if (detector.count >= 6) { // 6 fires in 5 minutes = flapping
        this.logger.warn(`Alert flapping detected for rule ${rule.id}, metric ${metric.id}`);
        return true;
      }
    } else {
      detector.count = 1;
    }

    detector.lastFired = now;
    this.flappingDetector.set(key, detector);
    return false;
  }

  private async fireAlert(rule: AlertRule, metric: RealtimeMetric | null, description: string): Promise<void> {
    const existingAlert = await this.findActiveAlert(rule, metric);
    if (existingAlert) {
      existingAlert.fireCount++;
      existingAlert.value = metric?.value;
      await this.alertRepo.save(existingAlert);
      return;
    }

    const alert = this.alertRepo.create({
      organizationId: rule.organizationId,
      alertType: rule.type,
      severity: rule.severity,
      status: RealtimeAlertStatus.FIRING,
      title: rule.name,
      description,
      metricName: rule.metricName,
      labels: { ...rule.labels, ...metric?.labels },
      value: metric?.value,
      threshold: rule.threshold,
      condition: rule.condition,
      context: {
        ruleId: rule.id,
        ruleName: rule.name,
        evaluationTime: new Date(),
        metric: metric?.value,
      } as AlertContext,
      annotations: rule.annotations,
      runbook: rule.runbook,
      startsAt: new Date(),
    } as RealtimeAlert);

    await this.alertRepo.save(alert);

    await this.sendNotifications(alert, rule.notificationChannels || []);
    await this.updateAlertGroup(alert);

    this.logger.log(`Alert fired: ${alert.title} (${alert.id})`);
  }

  private async findActiveAlert(rule: AlertRule, metric: RealtimeMetric | null): Promise<RealtimeAlert | null> {
    const queryBuilder = this.alertRepo
      .createQueryBuilder('a')
      .where('a.organizationId = :organizationId', { organizationId: rule.organizationId })
      .andWhere('a.status = :status', { status: RealtimeAlertStatus.FIRING })
      .andWhere('a.alertType = :alertType', { alertType: rule.type });

    if (rule.labels) {
      for (const [key, value] of Object.entries(rule.labels)) {
        queryBuilder.andWhere(`a.labels->>'${key}' = :${key}`, { [key]: value });
      }
    }

    if (metric?.labels) {
      for (const [key, value] of Object.entries(metric.labels)) {
        queryBuilder.andWhere(`a.labels->>'${key}' = :${key}`, { [key]: value });
      }
    }

    return queryBuilder.getOne();
  }

  private async resolveAlertsForRule(rule: AlertRule, metric: RealtimeMetric): Promise<void> {
    const alerts = await this.alertRepo.find({
      where: {
        organizationId: rule.organizationId,
        status: RealtimeAlertStatus.FIRING,
        alertType: rule.type,
      },
    });

    for (const alert of alerts) {
      const labelsMatch = this.labelsMatch(alert.labels, metric.labels);
      if (labelsMatch) {
        await this.resolveAlert(alert.id, 'auto', `Condition cleared: ${metric.value} ${rule.condition} ${rule.threshold}`);
      }
    }
  }

  private labelsMatch(alertLabels: Record<string, string> | null, metricLabels: Record<string, string> | null): boolean {
    if (!alertLabels && !metricLabels) return true;
    if (!alertLabels || !metricLabels) return false;

    for (const [key, value] of Object.entries(alertLabels)) {
      if (metricLabels[key] !== value) return false;
    }
    return true;
  }

  private async resolveAlert(alertId: string, resolvedBy: string, notes: string): Promise<void> {
    await this.alertRepo.update(alertId, {
      status: RealtimeAlertStatus.RESOLVED,
      resolvedBy,
      resolvedAt: new Date(),
      resolutionNotes: notes,
      endsAt: new Date(),
    });

    this.logger.log(`Alert resolved: ${alertId}`);
  }

  private async sendNotifications(alert: RealtimeAlert, channelIds: string[]): Promise<void> {
    for (const channelId of channelIds) {
      const channel = this.notificationChannels.get(channelId);
      if (!channel || !channel.enabled) continue;

      if (channel.severityFilter && !channel.severityFilter.includes(alert.severity)) {
        continue;
      }

      try {
        await this.sendNotification(alert, channel);
      } catch (error) {
        this.logger.error(`Failed to send notification via ${channelId}:`, error);
      }
    }
  }

  private async sendNotification(alert: RealtimeAlert, channel: NotificationChannel): Promise<void> {
    this.logger.debug(`Sending notification for alert ${alert.id} via ${channel.type} channel ${channel.id}`);

    switch (channel.type) {
      case 'email':
        await this.sendEmail(alert, channel);
        break;
      case 'slack':
        await this.sendSlack(alert, channel);
        break;
      case 'webhook':
        await this.sendWebhook(alert, channel);
        break;
      case 'pagerduty':
        await this.sendPagerDuty(alert, channel);
        break;
    }
  }

  private async sendEmail(alert: RealtimeAlert, channel: NotificationChannel): Promise<void> {
    this.logger.debug(`Sending email for alert ${alert.id}`);
  }

  private async sendSlack(alert: RealtimeAlert, channel: NotificationChannel): Promise<void> {
    const webhookUrl = channel.config.webhookUrl;
    if (!webhookUrl) return;

    const payload = {
      text: `*${alert.severity.toUpperCase()}: ${alert.title}*`,
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: `${alert.severity.toUpperCase()}: ${alert.title}` } },
        { type: 'section', text: { type: 'mrkdwn', text: alert.description || '' } },
        { type: 'section', fields: [
          { type: 'mrkdwn', text: `*Metric:* ${alert.metricName}` },
          { type: 'mrkdwn', text: `*Value:* ${alert.value}` },
          { type: 'mrkdwn', text: `*Threshold:* ${alert.threshold}` },
          { type: 'mrkdwn', text: `*Condition:* ${alert.condition}` },
        ]},
        { type: 'context', elements: [{ type: 'mrkdwn', text: `Alert ID: ${alert.id} | Fired at: ${alert.startsAt}` }] },
      ],
    };

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  }

  private async sendWebhook(alert: RealtimeAlert, channel: NotificationChannel): Promise<void> {
    const url = channel.config.url;
    if (!url) return;

    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...channel.config.headers },
      body: JSON.stringify({
        alert: {
          id: alert.id,
          title: alert.title,
          description: alert.description,
          severity: alert.severity,
          metricName: alert.metricName,
          value: alert.value,
          threshold: alert.threshold,
          condition: alert.condition,
          startsAt: alert.startsAt,
          labels: alert.labels,
          annotations: alert.annotations,
        },
      }),
    });
  }

  private async sendPagerDuty(alert: RealtimeAlert, channel: NotificationChannel): Promise<void> {
    this.logger.debug(`Sending PagerDuty for alert ${alert.id}`);
  }

  private async updateAlertGroup(alert: RealtimeAlert): Promise<void> {
    const groupKey = this.generateGroupKey(alert);
    let group = this.activeGroups.get(groupKey);

    if (!group) {
      group = {
        groupKey,
        alerts: [],
        firstAlertAt: alert.startsAt || new Date(),
        lastAlertAt: new Date(),
        count: 0,
        status: 'active',
      };
      this.activeGroups.set(groupKey, group);
    }

    group.alerts.push(alert);
    group.lastAlertAt = new Date();
    group.count++;
  }

  private generateGroupKey(alert: RealtimeAlert): string {
    const labels = alert.labels || {};
    const keyParts = [
      alert.organizationId,
      alert.alertType,
      alert.metricName,
      ...Object.entries(labels).map(([k, v]) => `${k}=${v}`),
    ];
    return keyParts.join('|');
  }

  async acknowledgeAlert(alertId: string, userId: string): Promise<void> {
    await this.alertRepo.update(alertId, {
      status: RealtimeAlertStatus.ACKNOWLEDGED,
      acknowledgedBy: userId,
      acknowledgedAt: new Date(),
    });
  }

  async resolveAlertManually(alertId: string, userId: string, notes: string): Promise<void> {
    await this.alertRepo.update(alertId, {
      status: RealtimeAlertStatus.RESOLVED,
      resolvedBy: userId,
      resolvedAt: new Date(),
      resolutionNotes: notes,
      endsAt: new Date(),
    });
  }

  async suppressAlert(alertId: string, durationMs: number): Promise<void> {
    const endsAt = new Date(Date.now() + durationMs);
    await this.alertRepo.update(alertId, {
      status: RealtimeAlertStatus.SUPPRESSED,
      endsAt,
    });
  }

  async getActiveAlerts(organizationId: string, severity?: RealtimeAlertSeverity): Promise<RealtimeAlert[]> {
    const where: any = { organizationId, status: RealtimeAlertStatus.FIRING };
    if (severity) where.severity = severity;
    return this.alertRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  async getAlertHistory(
    organizationId: string,
    startDate: Date,
    endDate: Date,
    status?: RealtimeAlertStatus,
  ): Promise<RealtimeAlert[]> {
    const queryBuilder = this.alertRepo
      .createQueryBuilder('a')
      .where('a.organizationId = :organizationId', { organizationId })
      .andWhere('a.createdAt >= :startDate', { startDate })
      .andWhere('a.createdAt <= :endDate', { endDate });

    if (status) queryBuilder.andWhere('a.status = :status', { status });

    return queryBuilder.orderBy('a.createdAt', 'DESC').limit(1000).getMany();
  }

  async createNotificationChannel(channel: Omit<NotificationChannel, 'id' | 'createdAt'>): Promise<NotificationChannel> {
    const newChannel: NotificationChannel = {
      ...channel,
      id: `channel_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
    };

    this.notificationChannels.set(newChannel.id, newChannel);
    return newChannel;
  }

  async listNotificationChannels(organizationId: string): Promise<NotificationChannel[]> {
    return Array.from(this.notificationChannels.values()).filter(c => c.organizationId === organizationId);
  }

  getAlertRules(): AlertRule[] {
    return Array.from(this.alertRules.values());
  }

  getEvaluationStats(): { rulesEvaluating: number; totalRules: number } {
    return {
      rulesEvaluating: this.evaluationIntervals.size,
      totalRules: this.alertRules.size,
    };
  }
}