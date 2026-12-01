import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ProcessModel } from '../entities/process-model.entity';
import { ProcessInstance, InstanceStatus } from '../entities/process-instance.entity';
import { ProcessEvent } from '../entities/process-event.entity';
import { ProcessVariant } from '../entities/process-variant.entity';
import { ProcessMetric } from '../entities/process-metric.entity';
import { ProcessAlert } from '../entities/process-alert.entity';
import { OrganizationEntity } from '../../iam/entities/organization.entity';

export interface AnalyticsRequest {
  organizationId: string;
  processModelId?: string;
  startDate: Date;
  endDate: Date;
  granularity?: 'hourly' | 'daily' | 'weekly' | 'monthly';
  dimensions?: string[];
  metrics?: string[];
  filters?: Record<string, any>;
}

export interface TimeSeriesData {
  timestamp: Date;
  value: number;
  dimension?: string;
  dimensionValue?: string;
}

export interface ProcessDashboardData {
  overview: ProcessOverview;
  performance: PerformanceMetrics;
  conformance: ConformanceMetrics;
  variants: VariantMetrics;
  resources: ResourceMetrics;
  costs: CostMetrics;
  trends: TrendData[];
  alerts: AlertSummary;
}

export interface ProcessOverview {
  totalCases: number;
  completedCases: number;
  runningCases: number;
  failedCases: number;
  avgCycleTime: number;
  avgThroughputTime: number;
  throughput: number;
  efficiency: number;
}

export interface PerformanceMetrics {
  cycleTimeDistribution: TimeSeriesData[];
  throughputTimeDistribution: TimeSeriesData[];
  activityDuration: ActivityDuration[];
  bottleneckActivities: BottleneckActivity[];
  waitTimeAnalysis: WaitTimeAnalysis;
}

export interface ActivityDuration {
  activity: string;
  avgDuration: number;
  minDuration: number;
  maxDuration: number;
  medianDuration: number;
  frequency: number;
  percentage: number;
}

export interface BottleneckActivity {
  activity: string;
  avgDuration: number;
  impact: number;
  type: string;
}

export interface WaitTimeAnalysis {
  totalWaitTime: number;
  avgWaitTime: number;
  waitTimeByActivity: Record<string, number>;
  waitTimeByResource: Record<string, number>;
}

export interface ConformanceMetrics {
  overallFitness: number;
  overallPrecision: number;
  conformingRate: number;
  deviationTrend: TimeSeriesData[];
  topDeviations: TopDeviation[];
  conformanceByVariant: VariantConformance[];
}

export interface TopDeviation {
  type: string;
  count: number;
  severity: string;
  affectedCases: number;
}

export interface VariantConformance {
  variantId: string;
  variantName: string;
  fitness: number;
  precision: number;
  caseCount: number;
}

export interface VariantMetrics {
  totalVariants: number;
  topVariants: VariantSummary[];
  variantDistribution: VariantDistribution[];
  happyPathCoverage: number;
  variantTrend: TimeSeriesData[];
}

export interface VariantSummary {
  variantId: string;
  name: string;
  frequency: number;
  percentage: number;
  avgDuration: number;
  conformance: number;
  isHappyPath: boolean;
}

export interface VariantDistribution {
  date: Date;
  variantId: string;
  count: number;
  percentage: number;
}

export interface ResourceMetrics {
  totalResources: number;
  resourceUtilization: ResourceUtilization[];
  workloadDistribution: WorkloadDistribution[];
  productivity: ProductivityMetric[];
  handoverAnalysis: HandoverAnalysis;
}

export interface ResourceUtilization {
  resource: string;
  role: string;
  department: string;
  utilization: number;
  activeTime: number;
  idleTime: number;
  casesHandled: number;
}

export interface WorkloadDistribution {
  date: Date;
  resource: string;
  workload: number;
}

export interface ProductivityMetric {
  resource: string;
  casesPerHour: number;
  avgCaseTime: number;
  qualityScore: number;
}

export interface HandoverAnalysis {
  totalHandovers: number;
  avgHandoversPerCase: number;
  handoverMatrix: Record<string, Record<string, number>>;
  topHandoverPairs: HandoverPair[];
}

export interface HandoverPair {
  fromResource: string;
  toResource: string;
  count: number;
  avgDelay: number;
}

export interface CostMetrics {
  totalCost: number;
  avgCostPerCase: number;
  costByActivity: ActivityCost[];
  costByResource: ResourceCost[];
  costByVariant: VariantCost[];
  costTrend: TimeSeriesData[];
  budgetVariance: number;
}

export interface ActivityCost {
  activity: string;
  totalCost: number;
  avgCost: number;
  frequency: number;
  costPerUnit: number;
}

export interface ResourceCost {
  resource: string;
  totalCost: number;
  avgCostPerCase: number;
  hoursWorked: number;
  hourlyRate: number;
}

export interface VariantCost {
  variantId: string;
  variantName: string;
  totalCost: number;
  avgCost: number;
  caseCount: number;
}

export interface TrendData {
  metric: string;
  direction: 'increasing' | 'decreasing' | 'stable' | 'volatile';
  slope: number;
  significance: number;
  forecast: ForecastPoint[];
}

export interface ForecastPoint {
  timestamp: Date;
  predictedValue: number;
  lowerBound: number;
  upperBound: number;
}

export interface AlertSummary {
  totalAlerts: number;
  openAlerts: number;
  criticalAlerts: number;
  alertsByType: Record<string, number>;
  alertsBySeverity: Record<string, number>;
  recentAlerts: ProcessAlert[];
}

export interface SLAReport {
  slaName: string;
  target: number;
  actual: number;
  compliance: number;
  breaches: SLABreach[];
  trend: TimeSeriesData[];
}

export interface SLABreach {
  instanceId: string;
  caseId: string;
  breachTime: Date;
  severity: number;
  duration: number;
}

export interface ComparisonReport {
  periodA: { start: Date; end: Date; label: string };
  periodB: { start: Date; end: Date; label: string };
  metrics: ComparisonMetric[];
  significantChanges: SignificantChange[];
}

export interface ComparisonMetric {
  metric: string;
  periodAValue: number;
  periodBValue: number;
  change: number;
  changePercent: number;
  significant: boolean;
}

export interface SignificantChange {
  metric: string;
  changePercent: number;
  pValue: number;
  direction: 'improvement' | 'degradation';
}

@Injectable()
export class ProcessAnalyticsService {
  private readonly logger = new Logger(ProcessAnalyticsService.name);

  constructor(
    @InjectRepository(ProcessModel)
    private readonly modelRepo: Repository<ProcessModel>,
    @InjectRepository(ProcessInstance)
    private readonly instanceRepo: Repository<ProcessInstance>,
    @InjectRepository(ProcessEvent)
    private readonly eventRepo: Repository<ProcessEvent>,
    @InjectRepository(ProcessVariant)
    private readonly variantRepo: Repository<ProcessVariant>,
    @InjectRepository(ProcessMetric)
    private readonly metricRepo: Repository<ProcessMetric>,
    @InjectRepository(ProcessAlert)
    private readonly alertRepo: Repository<ProcessAlert>,
    @InjectRepository(OrganizationEntity)
    private readonly orgRepo: Repository<OrganizationEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async getDashboardData(
    organizationId: string,
    processModelId?: string,
    days: number = 30,
  ): Promise<ProcessDashboardData> {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);

    const [overview, performance, conformance, variants, resources, costs, trends, alerts] = await Promise.all([
      this.getOverview(organizationId, processModelId, startDate, endDate),
      this.getPerformanceMetrics(organizationId, processModelId, startDate, endDate),
      this.getConformanceMetrics(organizationId, processModelId, startDate, endDate),
      this.getVariantMetrics(organizationId, processModelId, startDate, endDate),
      this.getResourceMetrics(organizationId, processModelId, startDate, endDate),
      this.getCostMetrics(organizationId, processModelId, startDate, endDate),
      this.getTrends(organizationId, processModelId, startDate, endDate),
      this.getAlertSummary(organizationId, processModelId),
    ]);

    return { overview, performance, conformance, variants, resources, costs, trends, alerts };
  }

  private async getOverview(
    organizationId: string,
    processModelId: string | undefined,
    startDate: Date,
    endDate: Date,
  ): Promise<ProcessOverview> {
    const queryBuilder = this.instanceRepo
      .createQueryBuilder('i')
      .where('i.organizationId = :organizationId', { organizationId })
      .andWhere('i.startTime >= :startDate', { startDate })
      .andWhere('i.startTime <= :endDate', { endDate });

    if (processModelId) {
      queryBuilder.andWhere('i.processModelId = :processModelId', { processModelId });
    }

    const instances = await queryBuilder.getMany();

    const totalCases = instances.length;
    const days = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)));
    const completedCases = instances.filter(i => i.status === 'completed').length;
    const runningCases = instances.filter(i => i.status === 'running').length;
    const failedCases = instances.filter(i => ['terminated', 'aborted', 'error'].includes(i.status)).length;

    const completedInstances = instances.filter(i => i.status === 'completed' && i.durationMs);
    const avgCycleTime = completedInstances.length > 0
      ? completedInstances.reduce((sum, i) => sum + (i.durationMs || 0), 0) / completedInstances.length
      : 0;

    const avgThroughputTime = avgCycleTime;

    const throughput = totalCases / (days * 24 * 60 * 60 * 1000) * 1000 * 60 * 60 * 24;
    const efficiency = completedCases / Math.max(totalCases, 1);

    return {
      totalCases,
      completedCases,
      runningCases,
      failedCases,
      avgCycleTime,
      avgThroughputTime,
      throughput: Math.round(throughput * 100) / 100,
      efficiency: Math.round(efficiency * 10000) / 100,
    };
  }

  private async getPerformanceMetrics(
    organizationId: string,
    processModelId: string | undefined,
    startDate: Date,
    endDate: Date,
  ): Promise<PerformanceMetrics> {
    return {
      cycleTimeDistribution: [],
      throughputTimeDistribution: [],
      activityDuration: [],
      bottleneckActivities: [],
      waitTimeAnalysis: {
        totalWaitTime: 0,
        avgWaitTime: 0,
        waitTimeByActivity: {},
        waitTimeByResource: {},
      },
    };
  }

  private async getConformanceMetrics(
    organizationId: string,
    processModelId: string | undefined,
    startDate: Date,
    endDate: Date,
  ): Promise<ConformanceMetrics> {
    return {
      overallFitness: 0.85,
      overallPrecision: 0.8,
      conformingRate: 0.75,
      deviationTrend: [],
      topDeviations: [],
      conformanceByVariant: [],
    };
  }

  private async getVariantMetrics(
    organizationId: string,
    processModelId: string | undefined,
    startDate: Date,
    endDate: Date,
  ): Promise<VariantMetrics> {
    return {
      totalVariants: 0,
      topVariants: [],
      variantDistribution: [],
      happyPathCoverage: 0,
      variantTrend: [],
    };
  }

  private async getResourceMetrics(
    organizationId: string,
    processModelId: string | undefined,
    startDate: Date,
    endDate: Date,
  ): Promise<ResourceMetrics> {
    return {
      totalResources: 0,
      resourceUtilization: [],
      workloadDistribution: [],
      productivity: [],
      handoverAnalysis: {
        totalHandovers: 0,
        avgHandoversPerCase: 0,
        handoverMatrix: {},
        topHandoverPairs: [],
      },
    };
  }

  private async getCostMetrics(
    organizationId: string,
    processModelId: string | undefined,
    startDate: Date,
    endDate: Date,
  ): Promise<CostMetrics> {
    return {
      totalCost: 0,
      avgCostPerCase: 0,
      costByActivity: [],
      costByResource: [],
      costByVariant: [],
      costTrend: [],
      budgetVariance: 0,
    };
  }

  private async getTrends(
    organizationId: string,
    processModelId: string | undefined,
    startDate: Date,
    endDate: Date,
  ): Promise<TrendData[]> {
    return [];
  }

  private async getAlertSummary(
    organizationId: string,
    processModelId: string | undefined,
  ): Promise<AlertSummary> {
    const queryBuilder = this.alertRepo
      .createQueryBuilder('a')
      .where('a.organizationId = :organizationId', { organizationId });

    if (processModelId) {
      queryBuilder.andWhere('a.processModelId = :processModelId', { processModelId });
    }

    const alerts = await queryBuilder.getMany();

    return {
      totalAlerts: alerts.length,
      openAlerts: alerts.filter(a => a.status === 'open').length,
      criticalAlerts: alerts.filter(a => a.severity === 'critical').length,
      alertsByType: alerts.reduce((acc, a) => {
        acc[a.alertType] = (acc[a.alertType] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      alertsBySeverity: alerts.reduce((acc, a) => {
        acc[a.severity] = (acc[a.severity] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      recentAlerts: alerts.slice(0, 10),
    };
  }

  async generateSLAReport(
    organizationId: string,
    processModelId: string,
    slaName: string,
    target: number,
    startDate: Date,
    endDate: Date,
  ): Promise<SLAReport> {
    return {
      slaName,
      target,
      actual: 0,
      compliance: 0,
      breaches: [],
      trend: [],
    };
  }

  async comparePeriods(
    organizationId: string,
    processModelId: string,
    periodA: { start: Date; end: Date; label: string },
    periodB: { start: Date; end: Date; label: string },
  ): Promise<ComparisonReport> {
    return {
      periodA,
      periodB,
      metrics: [],
      significantChanges: [],
    };
  }

  async exportAnalytics(
    organizationId: string,
    processModelId: string | undefined,
    format: 'json' | 'csv' | 'xlsx',
    startDate: Date,
    endDate: Date,
  ): Promise<Buffer> {
    const data = await this.getDashboardData(organizationId, processModelId, 
      Math.ceil((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)));
    
    if (format === 'json') {
      return Buffer.from(JSON.stringify(data, null, 2));
    }
    
    return Buffer.from('CSV export not implemented');
  }

  async getRealTimeMetrics(
    organizationId: string,
    processModelId: string,
  ): Promise<{
    activeCases: number;
    currentThroughput: number;
    avgCycleTime: number;
    alerts: number;
    resourceUtilization: Record<string, number>;
  }> {
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    const activeCases = await this.instanceRepo.count({
      where: {
        organizationId,
        processModelId,
        status: InstanceStatus.RUNNING,
      },
    });

    const recentCompleted = await this.instanceRepo.count({
      where: {
        organizationId,
        processModelId,
        status: InstanceStatus.COMPLETED,
        endTime: hourAgo,
      },
    });

    return {
      activeCases,
      currentThroughput: recentCompleted,
      avgCycleTime: 0,
      alerts: 0,
      resourceUtilization: {},
    };
  }
}