import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RiskRadarService } from '../risk-radar/risk-radar.service';
import { RiskRadarMathUtil } from '../risk-radar/risk-radar-math.util';
import { RiskRadarRisk, RiskSeverityBand, RiskStatus } from '../risk-radar/entities/risk.entity';
import { IntegrationEvent, EventStatus } from '../enterprise-integration-bus/entities/integration-event.entity';
import { IntelligenceInsight, InsightType, InsightSeverity, InsightStatus, InsightSource } from '../ai-decision-intelligence/entities/intelligence-insight.entity';

export interface RiskAnalyticsQuery {
  category?: string;
  minSeverity?: RiskSeverityBand;
  maxSeverity?: RiskSeverityBand;
  status?: RiskStatus | 'all';
  dateRange?: { from: Date; to: Date };
  tags?: string[];
  page?: number;
  limit?: number;
}

export interface RiskTrendAnalysis {
  risks: Array<{
    id: string;
    title: string;
    trend: 'improving' | 'stable' | 'worsening';
    scoreChange: number;
    expectedLossChange: number;
    timeToResolution?: number;
  }>;
  categoryTrends: Array<{
    category: string;
    averageChange: number;
    riskCount: number;
    topRisks: string[];
  }>;
}

export interface RiskHeatmapData {
  x: string;
  y: string;
  value: number;
  category: string;
  severity: RiskSeverityBand;
}

@Injectable()
export class AdvancedRiskAnalyticsService {
  private readonly logger = new Logger(AdvancedRiskAnalyticsService.name);

  constructor(
    @InjectRepository(RiskRadarRisk)
    private readonly riskRepo: Repository<RiskRadarRisk>,
    @InjectRepository(IntegrationEvent)
    private readonly eventRepo: Repository<IntegrationEvent>,
    @InjectRepository(IntelligenceInsight)
    private readonly insightRepo: Repository<IntelligenceInsight>,
    private readonly riskRadarService: RiskRadarService,
    private readonly mathUtil: RiskRadarMathUtil,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getRiskAnalytics(
    organizationId: string,
    query: RiskAnalyticsQuery = {},
  ): Promise<{
    total: number;
    activeRisks: number;
    highSeverity: number;
    riskProfile: Array<{
      category: string;
      count: number;
      avgScore: number;
      trending: 'up' | 'down' | 'stable';
    }>;
    heatmapData: RiskHeatmapData[];
    riskTimeline: Array<{ date: string; riskCount: number; avgScore: number }>;
  }> {
    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const qb = this.riskRepo
      .createQueryBuilder('risk')
      .where('risk.organization_id = :orgId', { orgId: organizationId });

    if (query.category) qb.andWhere('risk.category = :category', { category: query.category });
    if (query.status && query.status !== 'all') qb.andWhere('risk.status = :status', { status: query.status });
    if (query.minSeverity || query.maxSeverity) {
      // Risk score range filtering based on severity bands
    }
    if (query.dateRange) {
      qb.andWhere('risk.created_at BETWEEN :from AND :to', {
        from: query.dateRange.from,
        to: query.dateRange.to,
      });
    }

    const [risks, total] = await qb
      .orderBy('risk.composite_score', 'DESC')
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    const activeRisks = await this.riskRepo.count({
      where: {
        organization_id: organizationId,
        status: In([RiskStatus.ACTIVE, RiskStatus.ESCALATED, RiskStatus.MITIGATING]),
      },
    });

    const highSeverity = await this.riskRepo.count({
      where: {
        organization_id: organizationId,
        severity: In([RiskSeverityBand.HIGH, RiskSeverityBand.SEVERE]),
      },
    });

    const categoryStats = await this.riskRepo
      .createQueryBuilder('risk')
      .select('risk.category', 'category')
      .addSelect('COUNT(risk.id)', 'count')
      .addSelect('AVG(risk.composite_score)', 'avgScore')
      .where('risk.organization_id = :orgId', { orgId: organizationId })
      .groupBy('risk.category')
      .getRawMany();

    const riskProfile = categoryStats.map((stat) => ({
      category: stat.category,
      count: Number(stat.count),
      avgScore: Number(stat.avgScore),
      trending: 'stable' as const,
    }));

    const heatmapData = risks.map((risk) => ({
      x: risk.entity_type || 'general',
      y: risk.category,
      value: Number(risk.composite_score || 0),
      category: risk.category,
      severity: risk.severity,
    }));

    const riskTimeline = await this.generateRiskTimeline(organizationId);

    return {
      total,
      activeRisks,
      highSeverity,
      riskProfile,
      heatmapData,
      riskTimeline,
    };
  }

  async getRiskTrendAnalysis(
    organizationId: string,
    timeRangeDays = 30,
  ): Promise<RiskTrendAnalysis> {
    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - timeRangeDays);

    const risks = await this.riskRepo.find({
      where: {
        organization_id: organizationId,
        created_at: Between(fromDate, new Date()),
      },
      relations: ['assessments'],
    });

    const risksWithTrend = await Promise.all(
      risks.map(async (risk) => {
        const assessments = [...(risk.assessments || [])].sort(
          (a, b) => b.assessed_at.getTime() - a.assessed_at.getTime(),
        );

        if (assessments.length < 2) {
          return {
            id: risk.id,
            title: risk.title,
            trend: 'stable' as const,
            scoreChange: 0,
            expectedLossChange: 0,
          };
        }

        const currentScore = Number(assessments[0].snapshot.composite || 0);
        const previousScore = Number(assessments[1].snapshot.composite || 0);
        const scoreChange = currentScore - previousScore;

        const currentLoss = assessments[0].snapshot.expectedLoss || 0;
        const previousLoss = assessments[1].snapshot.expectedLoss || 0;
        const lossChange = currentLoss - previousLoss;

        return {
          id: risk.id,
          title: risk.title,
          trend:
            scoreChange > 1 ? ('worsening' as const) :
            scoreChange < -1 ? ('improving' as const) : ('stable' as const),
          scoreChange,
          expectedLossChange: lossChange,
        };
      }),
    );

    const categoryGroups = new Map<string, typeof risksWithTrend>();
    for (const item of risksWithTrend) {
      // Get category from original risk
      const risk = risks.find((r) => r.id === item.id);
      if (risk) {
        const cat = risk.category;
        if (!categoryGroups.has(cat)) {
          categoryGroups.set(cat, []);
        }
        categoryGroups.get(cat)!.push(item);
      }
    }

    const categoryTrends = Array.from(categoryGroups.entries()).map(
      ([category, items]) => ({
        category,
        averageChange: items.reduce((sum, i) => sum + i.scoreChange, 0) / items.length,
        riskCount: items.length,
        topRisks: items
          .sort((a, b) => Math.abs(b.scoreChange) - Math.abs(a.scoreChange))
          .slice(0, 3)
          .map((r) => r.title),
      }),
    );

    return {
      risks: risksWithTrend,
      categoryTrends,
    };
  }

  async predictRiskEscalations(
    organizationId: string,
    lookAheadDays = 7,
  ): Promise<{
    atRisk: Array<{
      riskId: string;
      title: string;
      predictedEscalationDate: Date;
      confidence: number;
      triggerIndicators: string[];
    }>;
    summary: {
      totalAtRisk: number;
      highConfidence: number;
      mediumConfidence: number;
      lowConfidence: number;
    };
  }> {
    const risks = await this.riskRepo.find({
      where: {
        organization_id: organizationId,
        status: In([RiskStatus.MONITORING, RiskStatus.ACTIVE]),
        composite_score: MoreThanOrEqual(40),
      },
      relations: ['indicators'],
    });

    const atRisk = [];

    for (const risk of risks) {
      const indicators = risk.indicators || [];
      // A rising normalised score (newest reading above the previous one) is the
      // indicator-level signal that a risk is accelerating toward escalation.
      const trendingIndicators = indicators.filter(
        (i) => Number(i.current_score || 0) - Number(i.previous_score || 0) > 0,
      );

      if (trendingIndicators.length > 0) {
        const scoreAcceleration = trendingIndicators.reduce(
          (sum, i) => sum + (Number(i.current_score || 0) - Number(i.previous_score || 0)),
          0,
        );

        const timeToEscalation = this.calculateTimeToEscalation(
          Number(risk.composite_score || 0),
          scoreAcceleration,
        );

        const confidence = Math.min(
          0.95,
          0.3 + trendingIndicators.length * 0.15 + scoreAcceleration * 0.05,
        );

        atRisk.push({
          riskId: risk.id,
          title: risk.title,
          predictedEscalationDate: new Date(Date.now() + timeToEscalation * 86400000),
          confidence,
          triggerIndicators: trendingIndicators.map((i) => i.code),
        });
      }
    }

    const highConfidence = atRisk.filter((r) => r.confidence >= 0.7);
    const mediumConfidence = atRisk.filter((r) => r.confidence >= 0.4 && r.confidence < 0.7);
    const lowConfidence = atRisk.filter((r) => r.confidence < 0.4);

    return {
      atRisk,
      summary: {
        totalAtRisk: atRisk.length,
        highConfidence: highConfidence.length,
        mediumConfidence: mediumConfidence.length,
        lowConfidence: lowConfidence.length,
      },
    };
  }

  private calculateTimeToEscalation(
    currentScore: number,
    acceleration: number,
  ): number {
    if (acceleration <= 0) return 365; // No risk of escalation

    const gapToEscalation = 70 - currentScore; // Gap to critical band
    const dailyIncrease = acceleration;

    if (dailyIncrease <= 0) return 365;

    return gapToEscalation / dailyIncrease;
  }

  async generateRiskInsightFromEvents(
    organizationId: string,
    eventTypes: string[] = ['SUPPLY_DISRUPTION', 'DEMAND_SPIKE', 'MARKET_VOLATILITY'],
  ): Promise<IntelligenceInsight[]> {
    const events = await this.eventRepo.find({
      where: {
        organization_id: organizationId,
        event_type: In(eventTypes),
        status: In([EventStatus.PROCESSED, EventStatus.RECEIVED]),
        received_at: Between(
          new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
          new Date(),
        ),
      },
    });

    const insights = [];

    for (const event of events) {
      const insight = this.eventEmitter.emit('risk_analytics.generate_insight', {
        organizationId,
        event,
      });
    }

    return insights;
  }

  async getRiskCorrelationMatrix(
    organizationId: string,
  ): Promise<{
    matrix: number[][];
    labels: string[];
    categories: string[];
  }> {
    const risks = await this.riskRepo.find({
      where: {
        organization_id: organizationId,
        status: Not(RiskStatus.ARCHIVED),
      },
      relations: ['indicators'],
    });

    const n = risks.length;
    const labels = risks.map((r) => r.title.substring(0, 15));
    const categories = risks.map((r) => r.category);

    const matrix: number[][] = Array(n)
      .fill(0)
      .map(() => Array(n).fill(0));

    // Simplified correlation - in production use actual statistical correlation
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (i === j) {
          matrix[i][j] = 1;
        } else {
          const sharedCategories =
            (risks[i].category === risks[j].category ? 0.5 : 0);
          const scoreDiff =
            Math.abs(
              Number(risks[i].composite_score || 0) -
                Number(risks[j].composite_score || 0),
            );
          const scoreCorrelation = Math.max(0, 1 - scoreDiff / 100);
          matrix[i][j] = (sharedCategories + scoreCorrelation) / 2;
        }
      }
    }

    return { matrix, labels, categories };
  }

  async getRiskDeduplicationReport(
    organizationId: string,
  ): Promise<{
    potentialDuplicates: Array<{
      riskId: string;
      title: string;
      confidence: number;
      similarRisks: Array<{
        riskId: string;
        title: string;
      }>;
    }>;
    recommendation: string;
  }> {
    const risks = await this.riskRepo.find({
      where: {
        organization_id: organizationId,
        status: Not(RiskStatus.ARCHIVED),
      },
    });

    const potentialDuplicates = [];

    for (let i = 0; i < risks.length; i++) {
      for (let j = i + 1; j < risks.length; j++) {
        const similarity = this.calculateRiskSimilarity(risks[i], risks[j]);

        if (similarity > 0.8) {
          // Check if already in list
          const existing = potentialDuplicates.find(
            (d) => d.riskId === risks[i].id,
          );

          if (existing) {
            existing.similarRisks.push({
              riskId: risks[j].id,
              title: risks[j].title,
            });
            existing.confidence = Math.max(existing.confidence, similarity);
          } else {
            potentialDuplicates.push({
              riskId: risks[i].id,
              title: risks[i].title,
              confidence: similarity,
              similarRisks: [
                { riskId: risks[j].id, title: risks[j].title },
              ],
            });
          }
        }
      }
    }

    return {
      potentialDuplicates,
      recommendation:
        potentialDuplicates.length > 0
          ? 'Review similar risks for consolidation opportunities'
          : 'No potential duplicates detected',
    };
  }

  private calculateRiskSimilarity(risk1: RiskRadarRisk, risk2: RiskRadarRisk): number {
    let score = 0;
    let maxScore = 4;

    // Category match
    if (risk1.category === risk2.category) score += 1;

    // Entity type match
    if (risk1.entity_type === risk2.entity_type) score += 1;

    // Title similarity (simple substring)
    if (
      risk1.title.toLowerCase().includes(risk2.title.toLowerCase()) ||
      risk2.title.toLowerCase().includes(risk1.title.toLowerCase())
    )
      score += 1;

    // Score proximity
    const scoreDiff =
      Math.abs((risk1.composite_score || 0) - (risk2.composite_score || 0));
    if (scoreDiff < 10) score += 1;

    return score / maxScore;
  }

  private async generateRiskTimeline(
    organizationId: string,
  ): Promise<Array<{ date: string; riskCount: number; avgScore: number }>> {
    const risks = await this.riskRepo.find({
      where: {
        organization_id: organizationId,
      },
    });

    const timeline = new Map<string, { count: number; totalScore: number }>();

    // Initialize 30 days
    const now = new Date();
    for (let i = 29; i >= 0; i--) {
      const date = new Date(now);
      date.setDate(date.getDate() - i);
      const key = date.toISOString().split('T')[0];
      timeline.set(key, { count: 0, totalScore: 0 });
    }

    // Populate with actual data
    for (const risk of risks) {
      const created = risk.created_at.toISOString().split('T')[0];
      const existing = timeline.get(created) || { count: 0, totalScore: 0 };
      existing.count += 1;
      existing.totalScore += Number(risk.composite_score || 0);
      timeline.set(created, existing);
    }

    return Array.from(timeline.entries()).map(([date, data]) => ({
      date,
      riskCount: data.count,
      avgScore: data.count > 0 ? data.totalScore / data.count : 0,
    }));
  }
}

// Helper for PostgreSQL Not operator
import { Not } from 'typeorm';