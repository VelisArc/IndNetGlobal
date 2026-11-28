import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Agent, AgentStatus } from './entities/agent.entity';
import { AgentExecution, AgentExecutionStatus } from './entities/agent-execution.entity';
import { AgentStep, StepStatus } from './entities/agent-step.entity';
import { AgentWorkflow, WorkflowStatus } from './entities/agent-workflow.entity';
import { AgentWorkflowStep, WorkflowStepStatus } from './entities/agent-workflow-step.entity';
import { AgentTool, ToolStatus } from './entities/agent-tool.entity';
import { AgentMemory } from './entities/agent-memory.entity';
import { AgentMessage } from './entities/agent-message.entity';

export interface AgentHealth {
  agentId: string;
  status: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
  lastCheck: Date;
  metrics: HealthMetrics;
  issues: HealthIssue[];
  uptime: number;
}

export interface HealthMetrics {
  cpuPercent: number;
  memoryPercent: number;
  diskPercent: number;
  networkLatencyMs: number;
  errorRate: number;
  responseTimeMs: number;
  throughput: number;
  uptimeSeconds: number;
  activeExecutions: number;
  queuedExecutions: number;
}

export interface HealthIssue {
  severity: 'info' | 'warning' | 'critical';
  message: string;
  component: string;
  timestamp: Date;
  resolved: boolean;
  resolvedAt?: Date;
}

export interface AgentMetrics {
  agentId: string;
  period: { from: Date; to: Date };
  executions: ExecutionMetrics;
  steps: StepMetrics;
  resources: ResourceMetrics;
  costs: CostMetrics;
  errors: ErrorMetrics;
}

export interface ExecutionMetrics {
  total: number;
  completed: number;
  failed: number;
  cancelled: number;
  successRate: number;
  avgDurationMs: number;
  avgLatencyMs: number;
  p50DurationMs: number;
  p95DurationMs: number;
  p99DurationMs: number;
  throughput: number;
}

export interface StepMetrics {
  total: number;
  completed: number;
  failed: number;
  skipped: number;
  avgDurationMs: number;
  byType: Record<string, StepTypeMetrics>;
}

export interface StepTypeMetrics {
  count: number;
  avgDurationMs: number;
  successRate: number;
  avgTokens: number;
  avgCost: number;
}

export interface ResourceMetrics {
  avgCpuPercent: number;
  peakCpuPercent: number;
  avgMemoryMB: number;
  peakMemoryMB: number;
  avgGpuPercent: number;
  networkBytesIn: number;
  networkBytesOut: number;
  diskReadMB: number;
  diskWriteMB: number;
}

export interface CostMetrics {
  totalCost: number;
  computeCost: number;
  tokenCost: number;
  storageCost: number;
  networkCost: number;
  costPerExecution: number;
  costPerToken: number;
  currency: string;
}

export interface ErrorMetrics {
  totalErrors: number;
  errorRate: number;
  byType: Record<string, number>;
  bySeverity: Record<string, number>;
  topErrors: TopError[];
}

export interface TopError {
  code: string;
  message: string;
  count: number;
  lastOccurrence: Date;
}

export interface SystemMetrics {
  totalAgents: number;
  activeAgents: number;
  healthyAgents: number;
  degradedAgents: number;
  unhealthyAgents: number;
  totalExecutions: number;
  runningExecutions: number;
  completedToday: number;
  failedToday: number;
  avgResponseTimeMs: number;
  systemErrorRate: number;
  totalCostToday: number;
  avgCostPerExecution: number;
}

export interface AlertRule {
  id: string;
  name: string;
  metric: string;
  condition: 'gt' | 'lt' | 'eq' | 'neq' | 'rate_of_change' | 'anomaly';
  threshold: number;
  duration: string;
  severity: 'info' | 'warning' | 'critical';
  channels: string[];
  enabled: boolean;
  agentIds?: string[];
  tags?: string[];
}

export interface Alert {
  id: string;
  ruleId: string;
  ruleName: string;
  agentId: string;
  agentName: string;
  metric: string;
  value: number;
  threshold: number;
  severity: 'info' | 'warning' | 'critical';
  status: 'firing' | 'resolved' | 'acknowledged' | 'suppressed';
  startsAt: Date;
  endsAt?: Date;
  acknowledgedAt?: Date;
  acknowledgedBy?: string;
  annotations: Record<string, string>;
  labels: Record<string, string>;
}

@Injectable()
export class AgentMonitoringService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AgentMonitoringService.name);
  private alertRules: Map<string, AlertRule> = new Map();
  private activeAlerts: Map<string, Alert> = new Map();
  private metricBuffers: Map<string, any[]> = new Map();
  private checkIntervals: Map<string, NodeJS.Timeout> = new Map();

  constructor(
    @InjectRepository(Agent)
    private readonly agentRepository: Repository<any>,
    @InjectRepository(AgentExecution)
    private readonly executionRepository: Repository<any>,
    @InjectRepository(AgentStep)
    private readonly stepRepository: Repository<any>,
    @InjectRepository(AgentWorkflow)
    private readonly workflowRepository: Repository<any>,
    @InjectRepository(AgentWorkflowStep)
    private readonly workflowStepRepository: Repository<any>,
    @InjectRepository(AgentTool)
    private readonly toolRepository: Repository<any>,
    @InjectRepository(AgentMemory)
    private readonly memoryRepository: Repository<any>,
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit() {
    await this.loadAlertRules();
    this.startMetricCollection();
    this.logger.log('Agent Monitoring Service initialized');
  }

  async onModuleDestroy() {
    for (const interval of this.checkIntervals.values()) {
      clearInterval(interval);
    }
    this.checkIntervals.clear();
  }

  private async loadAlertRules() {
    // Default alert rules
    const defaultRules: AlertRule[] = [
      {
        id: 'high-error-rate',
        name: 'High Error Rate',
        metric: 'error_rate',
        condition: 'gt',
        threshold: 0.05,
        duration: '5m',
        severity: 'critical',
        channels: ['slack', 'email'],
        enabled: true,
      },
      {
        id: 'high-latency',
        name: 'High Latency',
        metric: 'avg_latency_ms',
        condition: 'gt',
        threshold: 10000,
        duration: '5m',
        severity: 'warning',
        channels: ['slack'],
        enabled: true,
      },
      {
        id: 'high-memory',
        name: 'High Memory Usage',
        metric: 'memory_percent',
        condition: 'gt',
        threshold: 85,
        duration: '10m',
        severity: 'warning',
        channels: ['slack'],
        enabled: true,
      },
      {
        id: 'high-cpu',
        name: 'High CPU Usage',
        metric: 'cpu_percent',
        condition: 'gt',
        threshold: 90,
        duration: '10m',
        severity: 'warning',
        channels: ['slack'],
        enabled: true,
      },
      {
        id: 'execution-failure',
        name: 'Execution Failure Rate',
        metric: 'execution_failure_rate',
        condition: 'gt',
        threshold: 0.1,
        duration: '5m',
        severity: 'critical',
        channels: ['slack', 'pagerduty'],
        enabled: true,
      },
      {
        id: 'low-success-rate',
        name: 'Low Success Rate',
        metric: 'execution_success_rate',
        condition: 'lt',
        threshold: 0.9,
        duration: '10m',
        severity: 'warning',
        channels: ['slack'],
        enabled: true,
      },
      {
        id: 'high-cost',
        name: 'High Cost Per Execution',
        metric: 'cost_per_execution',
        condition: 'gt',
        threshold: 10,
        duration: '1h',
        severity: 'warning',
        channels: ['slack'],
        enabled: true,
      },
      {
        id: 'agent-unhealthy',
        name: 'Agent Unhealthy',
        metric: 'agent_health_status',
        condition: 'eq',
        threshold: 0, // 0 = unhealthy
        duration: '1m',
        severity: 'critical',
        channels: ['slack', 'pagerduty'],
        enabled: true,
      },
    ];

    for (const rule of defaultRules) {
      this.alertRules.set(rule.id, rule);
    }

    this.logger.log(`Loaded ${this.alertRules.size} alert rules`);
  }

  private startMetricCollection() {
    // Collect metrics every 30 seconds
    setInterval(() => this.collectMetrics(), 30000);

    // Check alerts every minute
    setInterval(() => this.checkAlerts(), 60000);

    // Cleanup old metrics every hour
    setInterval(() => this.cleanupOldMetrics(), 3600000);
  }

  // ============ HEALTH CHECKS ============

  async checkHealth(agentId: string): Promise<AgentHealth> {
    const agent = await this.agentRepository.findOne({ where: { id: agentId } });
    if (!agent) {
      return {
        agentId,
        status: 'unknown',
        lastCheck: new Date(),
        metrics: this.getEmptyMetrics(),
        issues: [{ severity: 'critical', message: 'Agent not found', component: 'registry', timestamp: new Date(), resolved: false }],
        uptime: 0,
      };
    }

    const metrics = await this.collectAgentMetrics(agent.id);
    const issues = await this.detectIssues(agent.id, metrics);
    const status = this.calculateHealthStatus(metrics, issues);
    const uptime = await this.calculateUptime(agent.id);

    const health: AgentHealth = {
      agentId,
      status,
      lastCheck: new Date(),
      metrics,
      issues,
      uptime,
    };

    // Store metrics for alerting
    this.bufferMetrics(agent.id, metrics);

    return health;
  }

  private async collectAgentMetrics(agentId: string): Promise<HealthMetrics> {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const [
      executions,
      steps,
      recentExecutions,
      recentSteps,
    ] = await Promise.all([
      this.executionRepository.find({ where: { agentId } }),
      this.stepRepository.find({ where: { execution: { agentId } as any } }), // Simplified
      this.executionRepository.find({
        where: { agentId, createdAt: MoreThan(oneHourAgo) as any },
      }),
      this.stepRepository.find({
        where: { execution: { agentId, createdAt: MoreThan(oneHourAgo) as any } as any }, // Simplified
      }),
    ]);

    const totalExecutions = executions.length;
    const completedExecutions = executions.filter(e => e.status === 'completed').length;
    const failedExecutions = executions.filter(e => e.status === 'failed').length;
    const runningExecutions = executions.filter(e => e.status === 'running').length;

    const completedSteps = steps.filter(s => s.status === 'completed').length;
    const failedSteps = steps.filter(s => s.status === 'failed').length;

    const recentCompleted = recentExecutions.filter(e => e.status === 'completed').length;
    const recentFailed = recentExecutions.filter(e => e.status === 'failed').length;
    const recentTotal = recentExecutions.length;

    const durations = executions.filter(e => e.durationMs).map(e => Number(e.durationMs));
    const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

    const sortedDurations = [...durations].sort((a, b) => a - b);
    const p50 = sortedDurations[Math.floor(sortedDurations.length * 0.5)] || 0;
    const p95 = sortedDurations[Math.floor(sortedDurations.length * 0.95)] || 0;
    const p99 = sortedDurations[Math.floor(sortedDurations.length * 0.99)] || 0;

    const errorRate = totalExecutions > 0 ? failedExecutions / totalExecutions : 0;
    const successRate = totalExecutions > 0 ? completedExecutions / totalExecutions : 1;
    const errorRateHour = recentTotal > 0 ? recentFailed / recentTotal : 0;

    // These would come from actual monitoring
    return {
      cpuPercent: Math.random() * 50, // Placeholder
      memoryPercent: Math.random() * 60,
      diskPercent: Math.random() * 30,
      networkLatencyMs: Math.random() * 100,
      errorRate: errorRateHour,
      responseTimeMs: Math.random() * 500,
      throughput: recentTotal / 3600, // per second
      uptimeSeconds: Math.random() * 86400 * 30,
      activeExecutions: runningExecutions,
      queuedExecutions: 0,
    };
  }

  private detectIssues(agentId: string, metrics: HealthMetrics): HealthIssue[] {
    const issues: HealthIssue[] = [];

    if (metrics.errorRate > 0.1) {
      issues.push({
        severity: 'critical',
        message: `Error rate is ${(metrics.errorRate * 100).toFixed(1)}%`,
        component: 'execution',
        timestamp: new Date(),
        resolved: false,
      });
    }

    if (metrics.cpuPercent > 90) {
      issues.push({
        severity: 'critical',
        message: `CPU usage is ${metrics.cpuPercent.toFixed(1)}%`,
        component: 'system',
        timestamp: new Date(),
        resolved: false,
      });
    } else if (metrics.cpuPercent > 75) {
      issues.push({
        severity: 'warning',
        message: `CPU usage is ${metrics.cpuPercent.toFixed(1)}%`,
        component: 'system',
        timestamp: new Date(),
        resolved: false,
      });
    }

    if (metrics.memoryPercent > 90) {
      issues.push({
        severity: 'critical',
        message: `Memory usage is ${metrics.memoryPercent.toFixed(1)}%`,
        component: 'system',
        timestamp: new Date(),
        resolved: false,
      });
    } else if (metrics.memoryPercent > 80) {
      issues.push({
        severity: 'warning',
        message: `Memory usage is ${metrics.memoryPercent.toFixed(1)}%`,
        component: 'system',
        timestamp: new Date(),
        resolved: false,
      });
    }

    if (metrics.networkLatencyMs > 500) {
      issues.push({
        severity: 'warning',
        message: `Network latency is ${metrics.networkLatencyMs.toFixed(0)}ms`,
        component: 'network',
        timestamp: new Date(),
        resolved: false,
      });
    }

    if (metrics.errorRate > 0.05) {
      issues.push({
        severity: 'warning',
        message: `Error rate is ${(metrics.errorRate * 100).toFixed(1)}%`,
        component: 'execution',
        timestamp: new Date(),
        resolved: false,
      });
    }

    return issues;
  }

  private calculateHealthStatus(metrics: HealthMetrics, issues: HealthIssue[]): 'healthy' | 'degraded' | 'unhealthy' | 'unknown' {
    const criticalIssues = issues.filter(i => i.severity === 'critical').length;
    const warningIssues = issues.filter(i => i.severity === 'warning').length;

    if (issues.some(i => i.severity === 'critical')) return 'unhealthy';
    if (issues.some(i => i.severity === 'warning')) return 'degraded';
    return 'healthy';
  }

  private async calculateUptime(agentId: string): Promise<number> {
    // Would calculate actual uptime from deployment
    return Math.random() * 86400 * 30;
  }

  private getEmptyMetrics(): HealthMetrics {
    return {
      cpuPercent: 0,
      memoryPercent: 0,
      diskPercent: 0,
      networkLatencyMs: 0,
      errorRate: 0,
      responseTimeMs: 0,
      throughput: 0,
      uptimeSeconds: 0,
      activeExecutions: 0,
      queuedExecutions: 0,
    };
  }

  // ============ METRICS COLLECTION ============

  private async collectMetrics(): Promise<void> {
    const agents = await this.agentRepository.find({ where: { status: 'active' } });

    for (const agent of agents) {
      try {
        const metrics = await this.collectAgentMetrics(agent.id);
        this.bufferMetrics(agent.id, metrics);
      } catch (error) {
        this.logger.error(`Failed to collect metrics for agent ${agent.id}: ${error.message}`);
      }
    }
  }

  private bufferMetrics(agentId: string, metrics: HealthMetrics): void {
    if (!this.metricBuffers.has(agentId)) {
      this.metricBuffers.set(agentId, []);
    }

    const buffer = this.metricBuffers.get(agentId)!;
    buffer.push({ ...metrics, timestamp: new Date() });

    // Keep only last 1000 entries
    if (buffer.length > 1000) {
      buffer.shift();
    }
  }

  private async checkAlerts(): Promise<void> {
    for (const [ruleId, rule] of this.alertRules) {
      if (!rule.enabled) continue;

      try {
        await this.evaluateAlertRule(rule);
      } catch (error) {
        this.logger.error(`Error evaluating alert rule ${ruleId}: ${error.message}`);
      }
    }
  }

  private async evaluateAlertRule(rule: AlertRule): Promise<void> {
    // Get agents to check
    let agentIds = rule.agentIds;
    if (!agentIds || agentIds.length === 0) {
      const agents = await this.agentRepository.find({ where: { status: 'active' } });
      agentIds = agents.map(a => a.id);
    }

    for (const agentId of agentIds) {
      const buffer = this.metricBuffers.get(agentId);
      if (!buffer || buffer.length === 0) continue;

      // Get recent metrics based on rule duration
      const durationMs = this.parseDuration(rule.duration);
      const cutoff = new Date(Date.now() - durationMs);
      const recentMetrics = buffer.filter(m => m.timestamp > cutoff);

      if (recentMetrics.length === 0) continue;

      // Calculate metric value
      const value = this.calculateMetricValue(recentMetrics, rule.metric);

      // Check condition
      const triggered = this.checkCondition(value, rule.condition, rule.threshold);

      if (triggered) {
        await this.fireAlert(rule, agentId, value);
      } else {
        await this.resolveAlert(rule.id, agentId);
      }
    }
  }

  private parseDuration(duration: string): number {
    const match = duration.match(/^(\d+)([smhd])$/);
    if (!match) return 60000; // default 1 minute

    const value = parseInt(match[1]);
    const unit = match[2];

    switch (unit) {
      case 's': return value * 1000;
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return 60000;
    }
  }

  private calculateMetricValue(metrics: any[], metric: string): number {
    if (metrics.length === 0) return 0;

    switch (metric) {
      case 'error_rate':
        return metrics.reduce((sum, m) => sum + m.errorRate, 0) / metrics.length;
      case 'avg_latency_ms':
        return metrics.reduce((sum, m) => sum + m.responseTimeMs, 0) / metrics.length;
      case 'cpu_percent':
        return metrics.reduce((sum, m) => sum + m.cpuPercent, 0) / metrics.length;
      case 'memory_percent':
        return metrics.reduce((sum, m) => sum + m.memoryPercent, 0) / metrics.length;
      case 'disk_percent':
        return metrics.reduce((sum, m) => sum + m.diskPercent, 0) / metrics.length;
      case 'network_latency_ms':
        return metrics.reduce((sum, m) => sum + m.networkLatencyMs, 0) / metrics.length;
      case 'avg_latency_ms':
        return metrics.reduce((sum, m) => sum + m.responseTimeMs, 0) / metrics.length;
      case 'execution_failure_rate':
        // Would need execution data
        return 0;
      case 'execution_success_rate':
        // Would need execution data
        return 1;
      case 'cost_per_execution':
        // Would need cost data
        return 0;
      case 'agent_health_status':
        // 0 = unhealthy, 1 = degraded, 2 = healthy
        return 2;
      default:
        return 0;
    }
  }

  private checkCondition(value: number, condition: string, threshold: number): boolean {
    switch (condition) {
      case 'gt': return value > threshold;
      case 'lt': return value < threshold;
      case 'eq': return value === threshold;
      case 'neq': return value !== threshold;
      case 'gte': return value >= threshold;
      case 'lte': return value <= threshold;
      case 'rate_of_change':
        // Would need previous value
        return false;
      case 'anomaly':
        // Would need statistical analysis
        return false;
      default:
        return false;
    }
  }

  private async fireAlert(rule: AlertRule, agentId: string, value: number): Promise<void> {
    const alertId = `alert-${rule.id}-${agentId}`;

    if (this.activeAlerts.has(alertId)) {
      // Alert already firing, update value
      const existing = this.activeAlerts.get(alertId)!;
      existing.value = value;
      return;
    }

    const agent = await this.agentRepository.findOne({ where: { id: agentId } });
    const agentName = agent?.name || 'Unknown';

    const alert: Alert = {
      id: alertId,
      ruleId: rule.id,
      ruleName: rule.name,
      agentId,
      agentName,
      metric: rule.metric,
      value,
      threshold: rule.threshold,
      severity: rule.severity,
      status: 'firing',
      startsAt: new Date(),
      annotations: {
        description: `${rule.name} triggered for agent ${agentName}`,
        value: value.toString(),
        threshold: rule.threshold.toString(),
      },
      labels: {
        agent_id: agentId,
        rule_id: rule.id,
        severity: rule.severity,
      },
    };

    this.activeAlerts.set(alertId, alert);

    // Send notifications
    await this.sendAlertNotifications(alert, rule.channels);

    this.eventEmitter.emit('alert.fired', { alert, rule });
    this.logger.warn(`Alert fired: ${rule.name} for agent ${agentName} (${value} ${rule.condition} ${rule.threshold})`);
  }

  private async resolveAlert(ruleId: string, agentId: string): Promise<void> {
    const alertId = `alert-${ruleId}-${agentId}`;
    const alert = this.activeAlerts.get(alertId);

    if (!alert) return;

    alert.status = 'resolved';
    alert.endsAt = new Date();

    this.activeAlerts.delete(alertId);

    this.eventEmitter.emit('alert.resolved', { alert, ruleId });
    this.logger.log(`Alert resolved: ${alert.ruleName} for agent ${alert.agentName}`);
  }

  private async sendAlertNotifications(alert: Alert, channels: string[]): Promise<void> {
    for (const channel of channels) {
      try {
        switch (channel) {
          case 'slack':
            await this.sendSlackNotification(alert);
            break;
          case 'email':
            await this.sendEmailNotification(alert);
            break;
          case 'pagerduty':
            await this.sendPagerDutyNotification(alert);
            break;
          case 'webhook':
            await this.sendWebhookNotification(alert);
            break;
        }
      } catch (error) {
        this.logger.error(`Failed to send ${channel} notification: ${error.message}`);
      }
    }
  }

  private async sendSlackNotification(alert: Alert): Promise<void> {
    // Would integrate with Slack API
  }

  private async sendEmailNotification(alert: Alert): Promise<void> {
    // Would integrate with email service
  }

  private async sendPagerDutyNotification(alert: Alert): Promise<void> {
    // Would integrate with PagerDuty API
  }

  private async sendWebhookNotification(alert: Alert): Promise<void> {
    // Would send to webhook URL
  }

  // ============ PUBLIC API ============

  async getHealth(agentId: string): Promise<any> {
    return this.checkHealth(agentId);
  }

  async getAgentMetrics(agentId: string, from: Date, to: Date): Promise<AgentMetrics> {
    const executions = await this.executionRepository.find({
      where: {
        agentId,
        createdAt: Between(from, to) as any,
      },
    });

    const steps = await this.stepRepository.find({
      where: { execution: { agentId, createdAt: Between(from, to) as any } as any }, // Simplified
    });

    const total = executions.length;
    const completed = executions.filter(e => e.status === AgentExecutionStatus.COMPLETED).length;
    const failed = executions.filter(e => e.status === AgentExecutionStatus.FAILED || e.status === AgentExecutionStatus.TIMEOUT).length;
    const cancelled = executions.filter(e => e.status === AgentExecutionStatus.CANCELLED).length;
    const durations = executions.map(e => Number(e.durationMs || 0)).filter(Number.isFinite).filter(value => value > 0).sort((a, b) => a - b);
    const avgDuration = durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length : 0;
    const terminal = completed + failed + cancelled;
    const stepCounts = {
      completed: steps.filter(step => step.status === StepStatus.COMPLETED).length,
      failed: steps.filter(step => step.status === StepStatus.FAILED).length,
      skipped: steps.filter(step => step.status === StepStatus.SKIPPED).length,
    };
    const stepDurations = steps.map(step => Number(step.durationMs || 0)).filter(Number.isFinite).filter(value => value > 0);
    const stepTypes: Record<string, StepTypeMetrics> = {};
    for (const step of steps) {
      const key = String(step.type);
      const current = stepTypes[key] || (stepTypes[key] = { count: 0, avgDurationMs: 0, successRate: 0, avgTokens: 0, avgCost: 0 });
      current.count += 1;
      const duration = Number(step.durationMs || 0);
      current.avgDurationMs += (duration - current.avgDurationMs) / current.count;
      current.successRate += ((step.status === StepStatus.COMPLETED ? 1 : 0) - current.successRate) / current.count;
      const tokens = Number((step.tokensUsed as any)?.totalTokens || 0);
      const cost = Number((step.cost as any)?.totalCost || (step.cost as any)?.amount || 0);
      current.avgTokens += (tokens - current.avgTokens) / current.count;
      current.avgCost += (cost - current.avgCost) / current.count;
    }

    const totalCost = executions.reduce((sum, execution) => sum + Number(execution.costAnalysis?.totalCost || 0), 0);
    const tokenCount = executions.reduce((sum, execution) => sum + Number(execution.metrics?.totalTokens || 0), 0);
    const errorGroups = new Map<string, { code: string; message: string; count: number; lastOccurrence: Date }>();
    for (const execution of executions.filter(item => item.error || item.errorDetails)) {
      const code = String(execution.errorDetails?.code || 'EXECUTION_ERROR');
      const message = String(execution.errorDetails?.message || execution.error || 'Execution failed');
      const prior = errorGroups.get(code);
      errorGroups.set(code, {
        code,
        message,
        count: (prior?.count || 0) + 1,
        lastOccurrence: !prior || execution.updatedAt > prior.lastOccurrence ? execution.updatedAt : prior.lastOccurrence,
      });
    }
    const resources = executions.map(execution => execution.resourceUsage).filter(Boolean);
    const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
    const cpu = resources.map(item => Number(item.avgCpuPercent || 0));
    const memory = resources.map(item => Number(item.memoryBytes || 0) / (1024 * 1024));
    const gpu = resources.map(item => Number(item.gpuSeconds || 0));
    const networkIn = resources.reduce((sum, item) => sum + Number(item.networkBytesIn || 0), 0);
    const networkOut = resources.reduce((sum, item) => sum + Number(item.networkBytesOut || 0), 0);

    return {
      agentId,
      period: { from, to },
      executions: {
        total,
        completed,
        failed,
        cancelled,
        successRate: terminal ? completed / terminal : 0,
        avgDurationMs: avgDuration,
        avgLatencyMs: avgDuration,
        p50DurationMs: durations[Math.floor((durations.length - 1) * 0.5)] || 0,
        p95DurationMs: durations[Math.floor((durations.length - 1) * 0.95)] || 0,
        p99DurationMs: durations[Math.floor((durations.length - 1) * 0.99)] || 0,
        throughput: (to.getTime() > from.getTime()) ? completed / ((to.getTime() - from.getTime()) / 1000) : 0,
      },
      steps: {
        total: steps.length,
        ...stepCounts,
        avgDurationMs: average(stepDurations),
        byType: stepTypes,
      },
      resources: {
        avgCpuPercent: average(cpu),
        peakCpuPercent: Math.max(0, ...cpu),
        avgMemoryMB: average(memory),
        peakMemoryMB: Math.max(0, ...memory),
        avgGpuPercent: average(gpu),
        networkBytesIn: networkIn,
        networkBytesOut: networkOut,
        diskReadMB: resources.reduce((sum, item) => sum + Number(item.diskBytesRead || 0), 0) / (1024 * 1024),
        diskWriteMB: resources.reduce((sum, item) => sum + Number(item.diskBytesWritten || 0), 0) / (1024 * 1024),
      },
      costs: {
        totalCost,
        computeCost: executions.reduce((sum, execution) => sum + Number(execution.costAnalysis?.computeCost || 0), 0),
        tokenCost: executions.reduce((sum, execution) => sum + Number(execution.costAnalysis?.tokenCost || 0), 0),
        storageCost: executions.reduce((sum, execution) => sum + Number(execution.costAnalysis?.storageCost || 0), 0),
        networkCost: executions.reduce((sum, execution) => sum + Number(execution.costAnalysis?.networkCost || 0), 0),
        costPerExecution: total ? totalCost / total : 0,
        costPerToken: tokenCount ? totalCost / tokenCount : 0,
        currency: executions.find(execution => execution.costAnalysis?.currency)?.costAnalysis?.currency || 'USD',
      },
      errors: {
        totalErrors: failed,
        errorRate: total ? failed / total : 0,
        byType: Object.fromEntries(Array.from(errorGroups.values()).map(error => [error.code, error.count])),
        bySeverity: failed ? { error: failed } : {},
        topErrors: Array.from(errorGroups.values()).sort((a, b) => b.count - a.count).slice(0, 10),
      },
    };
  }

  private calculateMetrics(agentId: string, executions: any[], steps: any[]): AgentMetrics {
    const totalExecutions = executions.length;
    const completed = executions.filter(e => e.status === 'completed').length;
    const failed = executions.filter(e => e.status === 'failed').length;
    const cancelled = executions.filter(e => e.status === 'cancelled').length;

    const durations = executions.filter(e => e.durationMs).map(e => Number(e.durationMs));
    const avgDuration = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;

    const sortedDurations = [...durations].sort((a, b) => a - b);
    const p50 = sortedDurations[Math.floor(sortedDurations.length * 0.5)] || 0;
    const p95 = sortedDurations[Math.floor(sortedDurations.length * 0.95)] || 0;
    const p99 = sortedDurations[Math.floor(sortedDurations.length * 0.99)] || 0;

    const stepDurations = steps.filter(s => s.durationMs).map(s => Number(s.durationMs));
    const avgStepDuration = stepDurations.length > 0 ? stepDurations.reduce((a, b) => a + b, 0) / stepDurations.length : 0;

    const stepTypes: Record<string, StepTypeMetrics> = {};
    for (const step of steps) {
      if (!stepTypes[step.type]) {
        stepTypes[step.type] = { count: 0, avgDurationMs: 0, successRate: 0, avgTokens: 0, avgCost: 0 };
      }
      const typeMetrics = stepTypes[step.type];
      typeMetrics.count++;
      typeMetrics.avgDurationMs = (typeMetrics.avgDurationMs * (typeMetrics.count - 1) + (step.durationMs || 0)) / typeMetrics.count;
      typeMetrics.successRate = (typeMetrics.successRate * (typeMetrics.count - 1) + (step.status === 'completed' ? 1 : 0)) / typeMetrics.count;
    }

    return {
      agentId: '',
      period: { from: new Date(), to: new Date() },
      executions: {
        total: 0,
        completed: 0,
        failed: 0,
        cancelled: 0,
        successRate: 0,
        avgDurationMs: 0,
        avgLatencyMs: 0,
        p50DurationMs: 0,
        p95DurationMs: 0,
        p99DurationMs: 0,
        throughput: 0,
      },
      steps: {
        total: 0,
        completed: 0,
        failed: 0,
        skipped: 0,
        avgDurationMs: 0,
        byType: {},
      },
      resources: {
        avgCpuPercent: 0,
        peakCpuPercent: 0,
        avgMemoryMB: 0,
        peakMemoryMB: 0,
        avgGpuPercent: 0,
        networkBytesIn: 0,
        networkBytesOut: 0,
        diskReadMB: 0,
        diskWriteMB: 0,
      },
      costs: {
        totalCost: 0,
        computeCost: 0,
        tokenCost: 0,
        storageCost: 0,
        networkCost: 0,
        costPerExecution: 0,
        costPerToken: 0,
        currency: 'USD',
      },
      errors: {
        totalErrors: 0,
        errorRate: 0,
        byType: {},
        bySeverity: {},
        topErrors: [],
      },
    };
  }

  async getSystemMetrics(): Promise<SystemMetrics> {
    const [
      totalAgents,
      activeAgents,
      healthyAgents,
      degradedAgents,
      unhealthyAgents,
      totalExecutions,
      runningExecutions,
      completedToday,
      failedToday,
    ] = await Promise.all([
      this.agentRepository.count(),
      this.agentRepository.count({ where: { status: 'active' } }),
      this.agentRepository.count({ where: { status: 'active' } }), // Would need health status
      this.agentRepository.count({ where: { status: 'degraded' } }),
      this.agentRepository.count({ where: { status: 'unhealthy' } }),
      this.executionRepository.count(),
      this.executionRepository.count({ where: { status: 'running' } }),
      this.executionRepository.count({
        where: {
          status: 'completed',
          createdAt: MoreThan(new Date(Date.now() - 24 * 60 * 60 * 1000)) as any,
        },
      }),
      this.executionRepository.count({
        where: {
          status: 'failed',
          createdAt: MoreThan(new Date(Date.now() - 24 * 60 * 60 * 1000)) as any,
        },
      }),
    ]);

    const avgLatency = await this.executionRepository
      .createQueryBuilder('e')
      .where('e.status = :status', { status: 'completed' })
      .andWhere('e.createdAt >= :date', { date: new Date(Date.now() - 24 * 60 * 60 * 1000) })
      .select('AVG(CAST(e.durationMs AS FLOAT))', 'avg')
      .getRawOne();

    return {
      totalAgents,
      activeAgents,
      healthyAgents,
      degradedAgents,
      unhealthyAgents,
      totalExecutions,
      runningExecutions,
      completedToday,
      failedToday,
      avgResponseTimeMs: avgLatency?.avg || 0,
      systemErrorRate: 0,
      totalCostToday: 0,
      avgCostPerExecution: 0,
    };
  }

  async getAgentStats(agentId: string): Promise<{
    totalExecutions: number;
    successRate: number;
    avgLatency: number;
    totalCost: number;
    errorRate: number;
  }> {
    const executions = await this.executionRepository.find({ where: { agentId } });
    const total = executions.length;
    const completed = executions.filter(e => e.status === 'completed').length;
    const failed = executions.filter(e => e.status === 'failed').length;
    const durations = executions.filter(e => e.durationMs).map(e => Number(e.durationMs));
    const avgLatency = durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
    const totalCost = executions.reduce((sum, e) => sum + (e.costAnalysis?.totalCost || 0), 0);

    return {
      totalExecutions: total,
      successRate: total > 0 ? completed / total : 0,
      avgLatency,
      totalCost,
      errorRate: total > 0 ? failed / total : 0,
    };
  }

  async getAlertRules(): Promise<AlertRule[]> {
    return Array.from(this.alertRules.values());
  }

  async createAlertRule(rule: Omit<AlertRule, 'id' | 'enabled'> & { id?: string; enabled?: boolean }): Promise<AlertRule> {
    const savedRule: AlertRule = {
      ...rule,
      id: rule.id || `rule-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      enabled: rule.enabled ?? true,
    };
    this.alertRules.set(savedRule.id, savedRule);
    return savedRule;
  }

  async updateAlertRule(ruleId: string, updates: Partial<AlertRule>): Promise<AlertRule | null> {
    const rule = this.alertRules.get(ruleId);
    if (!rule) return null;

    Object.assign(rule, updates);
    this.alertRules.set(ruleId, rule);
    return rule;
  }

  async deleteAlertRule(ruleId: string): Promise<void> {
    this.alertRules.delete(ruleId);
  }

  async getActiveAlerts(agentId?: string): Promise<Alert[]> {
    let alerts = Array.from(this.activeAlerts.values());
    if (agentId) {
      alerts = alerts.filter(a => a.agentId === agentId);
    }
    return alerts;
  }

  async acknowledgeAlert(alertId: string, userId: string): Promise<Alert | null> {
    const alert = this.activeAlerts.get(alertId);
    if (!alert) return null;

    alert.status = 'acknowledged';
    alert.acknowledgedAt = new Date();
    alert.acknowledgedBy = userId;
    return alert;
  }

  async suppressAlert(alertId: string, duration: string): Promise<Alert | null> {
    const alert = this.activeAlerts.get(alertId);
    if (!alert) return null;

    alert.status = 'suppressed';
    // Would set suppression expiry
    return alert;
  }

  // ============ CLEANUP ============

  private async cleanupOldMetrics(): Promise<void> {
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000); // 24 hours ago

    for (const [agentId, buffer] of this.metricBuffers) {
      const filtered = buffer.filter(m => m.timestamp > cutoff);
      this.metricBuffers.set(agentId, filtered);
    }

    // Clean up old alerts
    const alertCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000); // 7 days
    for (const [alertId, alert] of this.activeAlerts) {
      if (alert.status === 'resolved' && alert.endsAt && alert.endsAt < alertCutoff) {
        this.activeAlerts.delete(alertId);
      }
    }
  }

  async getMetrics(agentId: string, from: Date, to: Date): Promise<AgentMetrics> {
    return this.getAgentMetrics(agentId, from, to);
  }

  async getSystemHealth(): Promise<SystemMetrics> {
    return this.getSystemMetrics();
  }
}
