import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';

import { AiAgentExecution, ExecutionStatus } from '../entities/ai-agent-execution.entity';

export interface BudgetConfiguration {
  monthlyBudgetUsd: number;
  warningThreshold: number;
  criticalThreshold: number;
  resetCycle: 'monthly' | 'weekly' | 'daily';
  alertChannels: {
    email?: string[];
    slack?: string[];
    webhook?: string[];
  };
  createdAt: Date;
  updatedAt: Date;
}

export interface CostAnalysis {
  period: '24h' | '7d' | '30d' | '90d' | 'all';
  metric: 'per-execution' | 'per-user' | 'per-template';
  totalCostUsd: number;
  breakdown: {
    compute: number;
    storage: number;
    network: number;
    api: number;
    other: number;
  };
  dailyTotals: Array<{ date: string; cost: number }>;
  byStatus: Record<string, number>;
  byTrigger: Record<string, number>;
  byTemplate: Record<string, { cost: number; executions: number }>;
}

export interface ForecastResult {
  currentSpendingRate: number;
  projectedTo: Date;
  forecast: Array<{ period: string; predictedCost: number; confidence: number }>;
  recommendations: string[];
  alerts: Array<{ type: string; message: string; threshold: number }>;
}

@Injectable()
export class CostManagementService {
  private readonly logger = new Logger(CostManagementService.name);
  private budgets = new Map<string, BudgetConfiguration>();

  constructor(
    @InjectRepository(AiAgentExecution)
    private readonly executionRepository: Repository<AiAgentExecution>,
    private readonly configService: ConfigService,
  ) {}

  async getCostSummary(
    organizationId: string,
    period: '24h' | '7d' | '30d' | '90d' | 'all' = '7d',
    groupBy: 'day' | 'week' | 'month' | 'status' | 'trigger' | 'template' = 'day',
  ): Promise<{
    totalCostUsd: number;
    totalExecutions: number;
    avgCostPerExecution: number;
    breakdown: Record<string, number>;
    trends: Array<{ period: string; cost: number; executions: number }>;
  }> {
    const startDate = this.getDateOffset(period);

    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate })
      .getMany();

    let totalCost = 0;
    const breakdown: Record<string, number> = {};
    const trends = new Map<string, { cost: number; executions: number }>();

    for (const exec of executions) {
      const cost = exec.metrics?.cost_usd || 0;
      totalCost += cost;

      // Group by the specified dimension
      let key: string;
      if (groupBy === 'status') {
        key = exec.status;
      } else if (groupBy === 'trigger') {
        key = exec.trigger || 'manual';
      } else if (groupBy === 'template') {
        key = exec.installation?.template?.name || 'unknown';
      } else {
        const date = exec.created_at;
        if (groupBy === 'week') {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else if (groupBy === 'month') {
          key = date.toISOString().slice(0, 7);
        } else {
          key = date.toISOString().split('T')[0];
        }
      }

      if (!trends.has(key)) {
        trends.set(key, { cost: 0, executions: 0 });
      }

      const trend = trends.get(key)!;
      trend.cost += cost;
      trend.executions++;

      // Breakdown by various categories
      const category = this.categorizeCost(cost);
      breakdown[category] = (breakdown[category] || 0) + cost;
    }

    return {
      totalCostUsd: totalCost,
      totalExecutions: executions.length,
      avgCostPerExecution: executions.length > 0 ? totalCost / executions.length : 0,
      breakdown,
      trends: Array.from(trends.entries())
        .map(([period, data]) => ({ period, ...data }))
        .sort((a, b) => a.period.localeCompare(b.period)),
    };
  }

  async getCostBreakdown(
    organizationId: string,
    period: '24h' | '7d' | '30d' | '90d' | 'all' = '7d',
    metric: 'per-execution' | 'per-user' | 'per-template' = 'per-execution',
  ): Promise<CostAnalysis> {
    const startDate = this.getDateOffset(period);

    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate })
      .getMany();

    let totalCost = 0;
    const breakdown = {
      compute: 0,
      storage: 0,
      network: 0,
      api: 0,
      other: 0,
    };

    const dailyTotals = new Map<string, number>();
    const byStatus: Record<string, number> = {};
    const byTrigger: Record<string, number> = {};
    const byTemplate: Record<string, { cost: number; executions: number }> = {};

    for (const exec of executions) {
      const cost = exec.metrics?.cost_usd || 0;
      totalCost += cost;

      // Daily totals
      const date = exec.created_at.toISOString().split('T')[0];
      dailyTotals.set(date, (dailyTotals.get(date) || 0) + cost);

      // By status
      byStatus[exec.status] = (byStatus[exec.status] || 0) + cost;

      // By trigger
      const trigger = exec.trigger || 'manual';
      byTrigger[trigger] = (byTrigger[trigger] || 0) + cost;

      // By template
      const templateName = exec.installation?.template?.name || 'unknown';
      if (!byTemplate[templateName]) {
        byTemplate[templateName] = { cost: 0, executions: 0 };
      }
      byTemplate[templateName].cost += cost;
      byTemplate[templateName].executions++;

      // Breakdown categories
      if (cost > 0.1) {
        breakdown.compute += cost * 0.7;
        breakdown.api += cost * 0.2;
        breakdown.other += cost * 0.1;
      } else {
        breakdown.network += cost * 0.5;
        breakdown.storage += cost * 0.3;
        breakdown.other += cost * 0.2;
      }
    }

    return {
      period,
      metric,
      totalCostUsd: totalCost,
      breakdown,
      dailyTotals: Array.from(dailyTotals.entries())
        .map(([date, cost]) => ({ date, cost }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      byStatus,
      byTrigger,
      byTemplate,
    };
  }

  async getBudgetStatus(organizationId: string): Promise<{
    configuration?: BudgetConfiguration;
    currentSpending: {
      periodCostUsd: number;
      periodRemainingUsd: number;
      pctOfBudget: number;
      status: 'normal' | 'warning' | 'critical';
      alerts: string[];
    };
  }> {
    const config = this.budgets.get(organizationId) || {
      monthlyBudgetUsd: 1000,
      warningThreshold: 0.8,
      criticalThreshold: 0.95,
      resetCycle: 'monthly',
      alertChannels: {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    // Get current month spending
    const startOfMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', { startDate: startOfMonth })
      .getMany();

    const periodCostUsd = executions.reduce((sum, e) => sum + (e.metrics?.cost_usd || 0), 0);
    const periodRemainingUsd = config.monthlyBudgetUsd - periodCostUsd;
    const pctOfBudget = config.monthlyBudgetUsd > 0 ? periodCostUsd / config.monthlyBudgetUsd : 0;

    let status: 'normal' | 'warning' | 'critical' = 'normal';
    const alerts: string[] = [];

    if (pctOfBudget >= config.criticalThreshold) {
      status = 'critical';
      alerts.push(`CRITICAL: Budget is at ${(pctOfBudget * 100).toFixed(1)}% - $${periodCostUsd.toFixed(2)} of $${config.monthlyBudgetUsd} monthly budget`);
    } else if (pctOfBudget >= config.warningThreshold) {
      status = 'warning';
      alerts.push(`WARNING: Budget is at ${(pctOfBudget * 100).toFixed(1)}%`);
    }

    return {
      configuration: config,
      currentSpending: {
        periodCostUsd,
        periodRemainingUsd,
        pctOfBudget,
        status,
        alerts,
      },
    };
  }

  async setBudgetConfiguration(
    organizationId: string,
    monthlyBudgetUsd: number,
    warningThreshold?: number,
    criticalThreshold?: number,
    alertChannels?: { email?: string[]; slack?: string[]; webhook?: string[] },
  ): Promise<BudgetConfiguration> {
    const config: BudgetConfiguration = {
      monthlyBudgetUsd,
      warningThreshold: warningThreshold || 0.8,
      criticalThreshold: criticalThreshold || 0.95,
      resetCycle: 'monthly',
      alertChannels: alertChannels || {},
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    this.budgets.set(organizationId, config);

    this.logger.log(`Set budget configuration for organization ${organizationId}`);

    return config;
  }

  async resetBudgetTracking(organizationId: string): Promise<{ reset: boolean; previousSpending: number }> {
    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at >= :startDate', {
        startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
      })
      .getMany();

    const previousSpending = executions.reduce(
      (sum, e) => sum + (e.metrics?.cost_usd || 0),
      0,
    );

    // In a real implementation, would reset the tracking period
    return {
      reset: true,
      previousSpending,
    };
  }

  async getAlertHistory(
    organizationId: string,
    limit: number = 50,
  ): Promise<Array<{
    id: string;
    type: string;
    message: string;
    triggeredAt: Date;
    resolvedAt?: Date;
    cost: number;
    threshold: number;
  }>> {
    // Would query alert history from database
    return [];
  }

  async getOptimizationSuggestions(organizationId: string): Promise<string[]> {
    const budgetStatus = await this.getBudgetStatus(organizationId);
    const suggestions: string[] = [];

    if (budgetStatus.currentSpending.pctOfBudget > 0.7) {
      suggestions.push('Consider optimizing agent code to reduce execution time and costs');
    }

    const executions = await this.executionRepository.find({
      where: {
        organization_id: organizationId,
        status: ExecutionStatus.COMPLETED,
      },
      order: { created_at: 'DESC' },
      take: 100,
    });

    const avgDuration = executions.length > 0
      ? executions.reduce((sum, e) => sum + (e.metrics?.duration || 0), 0) / executions.length
      : 0;

    if (avgDuration > 300000) { // 5 minutes
      suggestions.push('Average execution duration is high. Consider implementing caching or streaming');
    }

    const highCostExecutions = executions.filter(e => e.metrics?.cost_usd > 1);
    if (highCostExecutions.length > executions.length * 0.1) {
      suggestions.push('High cost executions detected. Review pricing and resource allocation');
    }

    return suggestions;
  }

  async executeOptimization(
    organizationId: string,
    action: 'pause_non_essential' | 'scale_down' | 'cancel_high_cost' | 'optimize_templates',
    scope?: 'all' | 'specific',
    executionIds?: string[],
    threshold?: number,
  ): Promise<{ success: number; failed: number; details: any[] }> {
    const details: any[] = [];

    switch (action) {
      case 'pause_non_essential':
        // Would pause non-critical executions
        break;

      case 'scale_down':
        // Would scale down resources
        break;

      case 'cancel_high_cost':
        if (!threshold) {
          throw new BadRequestException('Threshold required for cancel_high_cost action');
        }
        const highCost = await this.executionRepository
          .createQueryBuilder('execution')
          .where('execution.organization_id = :organizationId', { organizationId })
          .andWhere('execution.metrics->>\'cost_usd\' > :threshold', { threshold })
          .andWhere('execution.status = :status', { status: ExecutionStatus.RUNNING })
          .getMany();

        for (const exec of highCost) {
          exec.status = ExecutionStatus.CANCELLED;
          await this.executionRepository.save(exec);
          details.push({ executionId: exec.id, action: 'cancelled', cost: exec.metrics?.cost_usd });
        }
        break;

      case 'optimize_templates':
        // Would trigger template optimization
        break;
    }

    return {
      success: details.length,
      failed: 0,
      details,
    };
  }

  async generateInvoice(
    organizationId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<{
    invoiceId: string;
    period: { start: string; end: string };
    items: Array<{
      executionId: string;
      name: string;
      cost: number;
      timestamp: Date;
    }>;
    total: number;
    tax?: number;
    subtotal: number;
  }> {
    const executions = await this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId })
      .andWhere('execution.created_at BETWEEN :start AND :end', { start: startDate, end: endDate })
      .getMany();

    const items = executions.map(e => ({
      executionId: e.id,
      name: e.name,
      cost: e.metrics?.cost_usd || 0,
      timestamp: e.created_at,
    }));

    const subtotal = items.reduce((sum, item) => sum + item.cost, 0);

    return {
      invoiceId: `INV-${new Date().toISOString().split('T')[0]}-${organizationId}`,
      period: {
        start: startDate.toISOString(),
        end: endDate.toISOString(),
      },
      items,
      total: subtotal,
      subtotal,
    };
  }

  async getInvoiceHistory(
    organizationId: string,
    limit: number = 10,
  ): Promise<Array<{
    invoiceId: string;
    period: string;
    total: number;
    issuedAt: Date;
  }>> {
    // Would query invoice history
    return [];
  }

  async getCostForecast(
    organizationId: string,
    days: number = 30,
    granularity: 'daily' | 'weekly' | 'hourly' = 'daily',
  ): Promise<ForecastResult> {
    const budgetStatus = await this.getBudgetStatus(organizationId);
    const currentSpending = budgetStatus.currentSpending.periodCostUsd;
    const budget = budgetStatus.configuration?.monthlyBudgetUsd || 1000;

    const dailyRate = currentSpending / Math.max(new Date().getDate(), 1);
    const projectedTotal = dailyRate * 30;

    const forecast = [];
    const periods = ['24h', '7d', '30d', 'all'];
    const predictedCosts = [
      dailyRate * 1,
      dailyRate * 7,
      dailyRate * 30,
      dailyRate * 90,
    ];

    for (let i = 0; i < periods.length; i++) {
      forecast.push({
        period: periods[i],
        predictedCost: predictedCosts[i],
        confidence: i < 2 ? 0.9 : 0.7,
      });
    }

    const recommendations = [];
    if (projectedTotal > budget * 0.9) {
      recommendations.push('Projected budget may be exceeded. Consider cost optimization.');
    }

    const alerts = [];
    if (projectedTotal > budget) {
      alerts.push({
        type: 'budget_warning',
        message: `Projected to exceed budget by $${(projectedTotal - budget).toFixed(2)}`,
        threshold: budget,
      });
    }

    return {
      currentSpendingRate: dailyRate,
      projectedTo: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
      forecast,
      recommendations,
      alerts,
    };
  }

  async getForecastScenarios(organizationId: string): Promise<Array<{
    scenario: string;
    projectedCost: number;
    savingsPotential: number;
    actions: string[];
  }>> {
    return [
      {
        scenario: 'baseline',
        projectedCost: 1500,
        savingsPotential: 0,
        actions: [],
      },
      {
        scenario: 'optimized',
        projectedCost: 1200,
        savingsPotential: 300,
        actions: ['Reduce idle executions', 'Use spot instances', 'Optimize prompts'],
      },
      {
        scenario: 'aggressive_optimization',
        projectedCost: 800,
        savingsPotential: 700,
        actions: ['Implement caching', 'Batch similar executions', 'Use cheaper providers'],
      },
    ];
  }

  private getDateOffset(period: string): Date {
    const now = new Date();
    switch (period) {
      case '24h':
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
      case '7d':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      case '30d':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      case '90d':
        return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }
  }

  private categorizeCost(cost: number): string {
    if (cost > 100) return 'compute';
    if (cost > 10) return 'api';
    if (cost > 1) return 'storage';
    return 'other';
  }

  async compareCostWithBenchmark(
    organizationId: string,
    executionIds: string[],
    benchmarkType: 'industry' | 'peer' | 'historical' = 'historical',
  ): Promise<{
    benchmarkType: string;
    benchmarkAvgCostUsd: number;
    executions: Array<{ executionId: string; name: string; costUsd: number; deltaUsd: number; variancePct: number }>;
  }> {
    const executions = executionIds.length
      ? await this.executionRepository.find({
          where: { id: In(executionIds), organization_id: organizationId },
        })
      : [];
    const orgExecutions = await this.executionRepository.find({
      where: { organization_id: organizationId },
      take: 100,
      order: { created_at: 'DESC' },
    });
    const historicalAvg = orgExecutions.length
      ? orgExecutions.reduce((sum, e) => sum + (e.metrics?.cost_usd || 0), 0) / orgExecutions.length
      : 0.05;
    const benchmarkAvgCostUsd =
      benchmarkType === 'industry' ? 0.08 : benchmarkType === 'peer' ? 0.06 : historicalAvg || 0.05;

    return {
      benchmarkType,
      benchmarkAvgCostUsd: Number(benchmarkAvgCostUsd.toFixed(6)),
      executions: executions.map((e) => {
        const cost = Number(e.metrics?.cost_usd || 0);
        const delta = cost - benchmarkAvgCostUsd;
        const variancePct = benchmarkAvgCostUsd > 0 ? (delta / benchmarkAvgCostUsd) * 100 : 0;
        return {
          executionId: e.id,
          name: e.name,
          costUsd: cost,
          deltaUsd: Number(delta.toFixed(6)),
          variancePct: Number(variancePct.toFixed(2)),
        };
      }),
    };
  }

  async exportCostData(
    organizationId: string,
    period: '24h' | '7d' | '30d' | '90d' | 'all' = '30d',
    format: 'csv' | 'json' = 'json',
  ): Promise<{ format: string; contentType: string; data: any; count: number }> {
    const startDate = this.getDateOffset(period);
    const qb = this.executionRepository
      .createQueryBuilder('execution')
      .where('execution.organization_id = :organizationId', { organizationId });
    if (period !== 'all') {
      qb.andWhere('execution.created_at >= :startDate', { startDate });
    }
    const executions = await qb.orderBy('execution.created_at', 'DESC').getMany();
    const rows = executions.map((e) => ({
      id: e.id,
      name: e.name,
      status: e.status,
      trigger: e.trigger,
      cost_usd: Number(e.metrics?.cost_usd || 0),
      duration_ms: Number(e.metrics?.duration || 0),
      created_at: e.created_at,
    }));

    if (format === 'csv') {
      const header = 'id,name,status,trigger,cost_usd,duration_ms,created_at';
      const body = rows.map((r) =>
        [r.id, `"${String(r.name).replace(/"/g, '""')}"`, r.status, r.trigger, r.cost_usd, r.duration_ms, r.created_at?.toISOString?.() || ''].join(','),
      );
      return {
        format: 'csv',
        contentType: 'text/csv',
        data: [header, ...body].join('\n'),
        count: rows.length,
      };
    }

    return {
      format: 'json',
      contentType: 'application/json',
      data: rows,
      count: rows.length,
    };
  }
}