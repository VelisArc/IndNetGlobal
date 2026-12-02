import {
  Injectable,
  Logger,
  OnModuleInit,
  forwardRef,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThan, MoreThan, IsNull, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';

import {
  CrossModuleSignal,
  SignalSourceModule,
  SignalType,
  SignalSeverity,
  SignalStatus,
} from '../entities/cross-module-signal.entity';

import {
  SignalCorrelation,
  CorrelationType,
  CorrelationStrength,
  CorrelationDirection,
  CorrelationStatus,
} from '../entities/signal-correlation.entity';

import {
  CrossModuleInsight,
  InsightType,
  InsightCategory,
  InsightPriority,
  InsightStatus,
  InsightImpactDimension,
  InsightAction,
} from '../entities/cross-module-insight.entity';

import {
  KnowledgeGraphNode,
  KnowledgeGraphEdge,
  GraphNodeType,
  GraphEdgeType,
  KnowledgeGraphCommunity,
  GraphTraversalPath,
  GraphNodeStatus,
} from '../entities/knowledge-graph.entity';

import {
  PredictiveModel,
  ModelTrainingRun,
  ModelPrediction,
  PredictionScenario,
  OptimizationJob,
  PredictiveModelType,
  PredictiveModelFramework,
  PredictiveModelStatus,
  PredictionHorizon,
  PredictionGranularity,
} from '../entities/predictive-intelligence.entity';

import {
  AutonomousAgent,
  AgentExecution,
  AgentChain,
  AgentLearningEvent,
  AgentType,
  AgentCapability,
  AgentTriggerType,
  AgentStatus,
  AgentExecutionStatus,
} from '../entities/autonomous-agent.entity';

import {
  pearsonCorrelation,
  spearmanCorrelation,
  crossCorrelationWithLag,
  dynamicTimeWarping,
  ensembleAnomalyScore,
  grangerCausality,
  pageRank,
  betweennessCentrality,
  louvainCommunities,
  shortestPath,
  detectPatterns,
  fuseSignals,
  buildGraph,
  GraphNode,
  GraphEdge,
  TimeSeriesPoint,
  TimeSeries,
  AnomalyScore,
  CorrelationResult,
  Pattern,
  FusedSignal,
} from '../utils/correlation-math.util';

import { AuditService } from '../../audit/audit.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { ActivityService } from '../../activity/activity.service';
import { AiIntelligenceService } from '../../ai-intelligence/ai-intelligence.service';
import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { RiskService } from '../../risk/risk.service';
import { ForecastingService } from '../../forecasting/forecasting.service';
import { InventoryService } from '../../inventory/inventory.service';
import { ProcurementService } from '../../procurement/procurement.service';
import { QualityService } from '../../quality/quality.service';
import { FinancialManagementService } from '../../financial-management/services/financial-management.service';
import { AnalyticsService } from '../../analytics/analytics.service';

interface SignalInput {
  sourceModule: SignalSourceModule;
  signalType: SignalType;
  severity: SignalSeverity;
  title: string;
  description?: string;
  entityType?: string;
  entityId?: string;
  correlationId?: string;
  payload?: Record<string, any>;
  context?: Record<string, any>;
  metadata?: Record<string, any>;
  tags?: string[];
  triggeredByUserId?: string;
  isAutomated?: boolean;
  automationRuleId?: string;
}

interface CorrelationRule {
  id: string;
  name: string;
  sourceModules: SignalSourceModule[];
  targetModules: SignalSourceModule[];
  signalTypes: SignalType[];
  timeWindowMinutes: number;
  minCorrelation: number;
  correlationType: CorrelationType;
  enabled: boolean;
}

@Injectable()
export class CrossModuleIntelligenceService implements OnModuleInit {
  private readonly logger = new Logger(CrossModuleIntelligenceService.name);
  private correlationRules: Map<string, CorrelationRule> = new Map();
  private signalBuffer: Map<string, CrossModuleSignal[]> = new Map();
  private readonly BUFFER_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

  constructor(
    @InjectRepository(CrossModuleSignal)
    private readonly signalRepo: Repository<CrossModuleSignal>,

    @InjectRepository(SignalCorrelation)
    private readonly correlationRepo: Repository<SignalCorrelation>,

    @InjectRepository(CrossModuleInsight)
    private readonly insightRepo: Repository<CrossModuleInsight>,

    @InjectRepository(InsightAction)
    private readonly insightActionRepo: Repository<InsightAction>,

    @InjectRepository(KnowledgeGraphNode)
    private readonly kgNodeRepo: Repository<KnowledgeGraphNode>,

    @InjectRepository(KnowledgeGraphEdge)
    private readonly kgEdgeRepo: Repository<KnowledgeGraphEdge>,

    @InjectRepository(KnowledgeGraphCommunity)
    private readonly kgCommunityRepo: Repository<KnowledgeGraphCommunity>,

    @InjectRepository(GraphTraversalPath)
    private readonly kgPathRepo: Repository<GraphTraversalPath>,

    @InjectRepository(PredictiveModel)
    private readonly modelRepo: Repository<PredictiveModel>,

    @InjectRepository(ModelTrainingRun)
    private readonly trainingRunRepo: Repository<ModelTrainingRun>,

    @InjectRepository(ModelPrediction)
    private readonly predictionRepo: Repository<ModelPrediction>,

    @InjectRepository(PredictionScenario)
    private readonly scenarioRepo: Repository<PredictionScenario>,

    @InjectRepository(OptimizationJob)
    private readonly optimizationRepo: Repository<OptimizationJob>,

    @InjectRepository(AutonomousAgent)
    private readonly agentRepo: Repository<AutonomousAgent>,

    @InjectRepository(AgentExecution)
    private readonly executionRepo: Repository<AgentExecution>,

    @InjectRepository(AgentChain)
    private readonly chainRepo: Repository<AgentChain>,

    @InjectRepository(AgentLearningEvent)
    private readonly learningRepo: Repository<AgentLearningEvent>,

    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,

    @InjectRepository(User)
    private readonly userRepo: Repository<User>,

    private readonly eventEmitter: EventEmitter2,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
    private readonly notificationsService: NotificationsService,
    private readonly activityService: ActivityService,
    @Inject(forwardRef(() => AiIntelligenceService))
    private readonly aiService: AiIntelligenceService,
    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelService: SupplierIntelligenceService,
    @Inject(forwardRef(() => RiskService))
    private readonly riskService: RiskService,
    @Inject(forwardRef(() => ForecastingService))
    private readonly forecastingService: ForecastingService,
    @Inject(forwardRef(() => InventoryService))
    private readonly inventoryService: InventoryService,
    @Inject(forwardRef(() => ProcurementService))
    private readonly procurementService: ProcurementService,
    @Inject(forwardRef(() => QualityService))
    private readonly qualityService: QualityService,
    @Inject(forwardRef(() => FinancialManagementService))
    private readonly financeService: FinancialManagementService,
    @Inject(forwardRef(() => AnalyticsService))
    private readonly analyticsService: AnalyticsService,
  ) {
    this.initializeDefaultCorrelationRules();
  }

  async onModuleInit() {
    this.logger.log('Cross-Module Intelligence Service initialized');
    await this.loadCorrelationRules();
    await this.rebuildKnowledgeGraph();
  }

  // ============================================================
  // Signal Management
  // ============================================================

  async emitSignal(input: SignalInput, organizationId: string): Promise<CrossModuleSignal> {
    const signal = this.signalRepo.create({
      organizationId,
      sourceModule: input.sourceModule,
      signalType: input.signalType,
      severity: input.severity,
      title: input.title,
      description: input.description,
      entityType: input.entityType,
      entityId: input.entityId,
      correlationId: input.correlationId,
      payload: input.payload,
      context: input.context,
      metadata: input.metadata,
      tags: input.tags,
      triggeredByUserId: input.triggeredByUserId,
      isAutomated: input.isAutomated || false,
      automationRuleId: input.automationRuleId,
      confidenceScore: this.calculateInitialConfidence(input),
    });

    const saved = await this.signalRepo.save(signal);

    // Add to buffer for real-time correlation
    this.addToBuffer(organizationId, saved);

    // Trigger real-time correlation detection
    this.detectCorrelationsForSignal(saved);

    // Emit event for other modules
    this.eventEmitter.emit('cross-module.signal.created', {
      signal: saved,
      organizationId,
    });

    // Check if any agents should be triggered
    await this.checkAgentTriggers(saved);

    return saved;
  }

  async getSignals(
    organizationId: string,
    filters: {
      sourceModule?: SignalSourceModule;
      signalType?: SignalType;
      severity?: SignalSeverity;
      status?: SignalStatus;
      entityType?: string;
      entityId?: string;
      correlationId?: string;
      startDate?: Date;
      endDate?: Date;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<{ signals: CrossModuleSignal[]; total: number }> {
    const qb = this.signalRepo.createQueryBuilder('signal')
      .where('signal.organizationId = :organizationId', { organizationId });

    if (filters.sourceModule) qb.andWhere('signal.sourceModule = :sourceModule', { sourceModule: filters.sourceModule });
    if (filters.signalType) qb.andWhere('signal.signalType = :signalType', { signalType: filters.signalType });
    if (filters.severity) qb.andWhere('signal.severity = :severity', { severity: filters.severity });
    if (filters.status) qb.andWhere('signal.status = :status', { status: filters.status });
    if (filters.entityType) qb.andWhere('signal.entityType = :entityType', { entityType: filters.entityType });
    if (filters.entityId) qb.andWhere('signal.entityId = :entityId', { entityId: filters.entityId });
    if (filters.correlationId) qb.andWhere('signal.correlationId = :correlationId', { correlationId: filters.correlationId });
    if (filters.startDate) qb.andWhere('signal.createdAt >= :startDate', { startDate: filters.startDate });
    if (filters.endDate) qb.andWhere('signal.createdAt <= :endDate', { endDate: filters.endDate });

    qb.orderBy('signal.createdAt', 'DESC');

    const total = await qb.getCount();

    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const signals = await qb.getMany();
    return { signals, total };
  }

  async acknowledgeSignal(signalId: string, userId: string, organizationId: string): Promise<CrossModuleSignal> {
    const signal = await this.signalRepo.findOne({ where: { id: signalId, organizationId } });
    if (!signal) throw new Error('Signal not found');

    signal.status = SignalStatus.ACKNOWLEDGED;
    signal.acknowledgedByUserId = userId;
    signal.acknowledgedAt = new Date();
    return this.signalRepo.save(signal);
  }

  async resolveSignal(signalId: string, userId: string, organizationId: string, notes?: string): Promise<CrossModuleSignal> {
    const signal = await this.signalRepo.findOne({ where: { id: signalId, organizationId } });
    if (!signal) throw new Error('Signal not found');

    signal.status = SignalStatus.RESOLVED;
    signal.resolvedAt = new Date();
    signal.resolutionNotes = notes;
    return this.signalRepo.save(signal);
  }

  // ============================================================
  // Correlation Detection
  // ============================================================

  private async detectCorrelationsForSignal(newSignal: CrossModuleSignal): Promise<void> {
    const organizationId = newSignal.organizationId;
    const buffer = this.signalBuffer.get(organizationId) || [];
    const recentSignals = buffer.filter(s =>
      s.id !== newSignal.id &&
      s.createdAt > new Date(Date.now() - 24 * 60 * 60 * 1000) // Last 24 hours
    );

    for (const existingSignal of recentSignals) {
      const correlations = await this.analyzeSignalPair(newSignal, existingSignal);
      for (const correlation of correlations) {
        await this.saveCorrelation(correlation, organizationId);
      }
    }
  }

  private async analyzeSignalPair(
    signal1: CrossModuleSignal,
    signal2: CrossModuleSignal
  ): Promise<Partial<SignalCorrelation>[]> {
    const correlations: Partial<SignalCorrelation>[] = [];

    // Entity-based correlation (same entity referenced)
    if (signal1.entityId && signal2.entityId && signal1.entityId === signal2.entityId) {
      correlations.push({
        sourceSignalId: signal1.id,
        targetSignalId: signal2.id,
        correlationId: `entity_${signal1.entityId}_${Date.now()}`,
        correlationType: CorrelationType.ENTITY_BASED,
        strength: CorrelationStrength.STRONG,
        direction: CorrelationDirection.BIDIRECTIONAL,
        confidenceScore: 0.9,
        evidence: { sharedEntityId: signal1.entityId, sharedEntityType: signal1.entityType },
        description: `Both signals reference the same ${signal1.entityType}: ${signal1.entityId}`,
        businessImpact: `Changes to ${signal1.entityType} ${signal1.entityId} may affect both ${signal1.sourceModule} and ${signal2.sourceModule}`,
        recommendedActions: [`Review ${signal1.entityType} ${signal1.entityId} for cross-module impact`],
        isAutomated: true,
        detectionRuleId: 'entity_based_correlation',
      });
    }

    // Temporal correlation (time-proximate signals)
    const timeDiffMinutes = Math.abs(signal1.createdAt.getTime() - signal2.createdAt.getTime()) / (60 * 1000);
    if (timeDiffMinutes < 60) { // Within 1 hour
      correlations.push({
        sourceSignalId: signal1.id,
        targetSignalId: signal2.id,
        correlationId: `temporal_${signal1.id}_${signal2.id}`,
        correlationType: CorrelationType.TEMPORAL,
        strength: timeDiffMinutes < 5 ? CorrelationStrength.VERY_STRONG :
                  timeDiffMinutes < 15 ? CorrelationStrength.STRONG :
                  timeDiffMinutes < 30 ? CorrelationStrength.MODERATE : CorrelationStrength.WEAK,
        direction: signal1.createdAt < signal2.createdAt ? CorrelationDirection.UNIDIRECTIONAL : CorrelationDirection.UNIDIRECTIONAL,
        confidenceScore: Math.max(0.3, 1 - timeDiffMinutes / 60),
        timeLagMinutes: Math.round(timeDiffMinutes),
        evidence: { timeDifferenceMinutes: timeDiffMinutes },
        description: `Signals occurred within ${Math.round(timeDiffMinutes)} minutes of each other`,
        businessImpact: 'Temporal proximity suggests potential causal relationship',
        recommendedActions: ['Investigate if first signal caused second', 'Check for common root cause'],
        isAutomated: true,
        detectionRuleId: 'temporal_proximity',
      });
    }

    // Module-based correlation rules
    const ruleKey = `${signal1.sourceModule}_${signal2.sourceModule}`;
    const rule = this.correlationRules.get(ruleKey);
    if (rule && rule.enabled) {
      if (rule.signalTypes.includes(signal1.signalType) || rule.signalTypes.includes(signal2.signalType)) {
        correlations.push({
          sourceSignalId: signal1.id,
          targetSignalId: signal2.id,
          correlationId: `rule_${rule.id}_${Date.now()}`,
          correlationType: rule.correlationType,
          strength: CorrelationStrength.MODERATE,
          direction: CorrelationDirection.BIDIRECTIONAL,
          confidenceScore: 0.7,
          evidence: { ruleId: rule.id, ruleName: rule.name },
          description: `Correlation detected via rule: ${rule.name}`,
          businessImpact: `Cross-module pattern between ${signal1.sourceModule} and ${signal2.sourceModule}`,
          recommendedActions: ['Review correlation rule configuration', 'Validate business relevance'],
          isAutomated: true,
          detectionRuleId: rule.id,
        });
    }
    }

    return correlations;
  }

  private async saveCorrelation(
    correlation: Partial<SignalCorrelation>,
    organizationId: string
  ): Promise<SignalCorrelation> {
    // Check if correlation already exists
    const existing = await this.correlationRepo.findOne({
      where: {
        organizationId,
        sourceSignalId: correlation.sourceSignalId!,
        targetSignalId: correlation.targetSignalId!,
        correlationType: correlation.correlationType!,
      },
    });

    if (existing) {
      // Update confidence if higher
      if (correlation.confidenceScore && correlation.confidenceScore > existing.confidenceScore) {
        existing.confidenceScore = correlation.confidenceScore;
        existing.evidence = { ...existing.evidence, ...correlation.evidence };
        return this.correlationRepo.save(existing);
      }
      return existing;
    }

    const newCorrelation = this.correlationRepo.create({
      organizationId,
      ...correlation,
      status: CorrelationStatus.PROPOSED,
    });

    return this.correlationRepo.save(newCorrelation);
  }

  async runBatchCorrelationAnalysis(organizationId: string, timeWindowHours: number = 24): Promise<SignalCorrelation[]> {
    const since = new Date(Date.now() - timeWindowHours * 60 * 60 * 1000);
    const signals = await this.signalRepo.find({
      where: { organizationId, createdAt: MoreThan(since) },
      order: { createdAt: 'ASC' },
    });

    const correlations: SignalCorrelation[] = [];

    // Convert signals to time series for mathematical correlation
    const signalGroups = new Map<string, TimeSeriesPoint[]>();
    for (const signal of signals) {
      if (signal.entityId && signal.payload?.value !== undefined) {
        const key = `${signal.entityType}:${signal.entityId}`;
        if (!signalGroups.has(key)) signalGroups.set(key, []);
        signalGroups.get(key)!.push({
          timestamp: signal.createdAt.getTime(),
          value: Number(signal.payload.value),
          metadata: { entityId: signal.entityId, signalType: signal.signalType },
        });
      }
    }

    // Cross-correlation analysis
    const groupEntries = Array.from(signalGroups.entries());
    for (let i = 0; i < groupEntries.length; i++) {
      for (let j = i + 1; j < groupEntries.length; j++) {
        const [key1, series1] = groupEntries[i];
        const [key2, series2] = groupEntries[j];

        if (series1.length >= 10 && series2.length >= 10) {
          const results = crossCorrelationWithLag(series1, series2, 1440, 60);
          for (const result of results.slice(0, 3)) { // Top 3 correlations per pair
            if (result.confidence > 0.7 && Math.abs(result.strength) > 0.5) {
              const sourceSignal = signals.find(s => s.entityId === result.sourceEntityId);
              const targetSignal = signals.find(s => s.entityId === result.targetEntityId);
              if (sourceSignal && targetSignal) {
                const correlation = await this.saveCorrelation({
                  sourceSignalId: sourceSignal.id,
                  targetSignalId: targetSignal.id,
                  correlationId: `statistical_${result.correlationId}`,
                  correlationType: CorrelationType.STATISTICAL,
                  strength: Math.abs(result.strength) > 0.8 ? CorrelationStrength.VERY_STRONG :
                            Math.abs(result.strength) > 0.6 ? CorrelationStrength.STRONG : CorrelationStrength.MODERATE,
                  direction: result.strength > 0 ? CorrelationDirection.BIDIRECTIONAL : CorrelationDirection.BIDIRECTIONAL,
                  confidenceScore: result.confidence,
                  statisticalSignificance: 1 - result.pValue,
                  timeLagMinutes: result.timeLag,
                  evidence: result.evidence,
                  description: `Statistical correlation (r=${result.strength.toFixed(2)}, p=${result.pValue.toFixed(4)})`,
                  businessImpact: `Strong statistical relationship between ${key1} and ${key2}`,
                  recommendedActions: ['Validate correlation with domain experts', 'Consider for predictive modeling'],
                  isAutomated: true,
                  detectionRuleId: 'statistical_cross_correlation',
                }, organizationId);
                correlations.push(correlation);
              }
            }
          }
        }
      }
    }

    // Granger causality for temporal precedence
    for (let i = 0; i < groupEntries.length; i++) {
      for (let j = 0; j < groupEntries.length; j++) {
        if (i === j) continue;
        const [, series1] = groupEntries[i];
        const [, series2] = groupEntries[j];
        if (series1.length >= 20 && series2.length >= 20) {
          const causality = grangerCausality(
            series1.map(p => ({ ...p, metadata: { entityId: p.metadata.entityId } })),
            series2.map(p => ({ ...p, metadata: { entityId: p.metadata.entityId } }))
          );
          if (causality && causality.confidence > 0.6) {
            const causeSignal = signals.find(s => s.entityId === causality.causeId);
            const effectSignal = signals.find(s => s.entityId === causality.effectId);
            if (causeSignal && effectSignal) {
              const correlation = await this.saveCorrelation({
                sourceSignalId: causeSignal.id,
                targetSignalId: effectSignal.id,
                correlationId: `causal_${causeSignal.id}_${effectSignal.id}`,
                correlationType: CorrelationType.CAUSAL,
                strength: CorrelationStrength.STRONG,
                direction: CorrelationDirection.UNIDIRECTIONAL,
                confidenceScore: causality.confidence,
                timeLagMinutes: causality.timeLag,
                evidence: { method: causality.method, confounders: causality.confounders },
                description: `Granger causality detected: ${causeSignal.entityType} causes ${effectSignal.entityType} with ${causality.timeLag}min lag`,
                businessImpact: 'Causal relationship enables predictive intervention',
                recommendedActions: ['Use for predictive modeling', 'Design intervention strategies'],
                isAutomated: true,
                detectionRuleId: 'granger_causality',
              }, organizationId);
              correlations.push(correlation);
            }
          }
        }
      }
    }

    this.logger.log(`Batch correlation analysis completed for ${organizationId}: ${correlations.length} new correlations`);
    return correlations;
  }

  async getCorrelations(
    organizationId: string,
    filters: {
      correlationType?: CorrelationType;
      status?: CorrelationStatus;
      sourceSignalId?: string;
      targetSignalId?: string;
      minConfidence?: number;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<{ correlations: SignalCorrelation[]; total: number }> {
    const qb = this.correlationRepo.createQueryBuilder('corr')
      .where('corr.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('corr.sourceSignal', 'source')
      .leftJoinAndSelect('corr.targetSignal', 'target');

    if (filters.correlationType) qb.andWhere('corr.correlationType = :correlationType', { correlationType: filters.correlationType });
    if (filters.status) qb.andWhere('corr.status = :status', { status: filters.status });
    if (filters.sourceSignalId) qb.andWhere('corr.sourceSignalId = :sourceSignalId', { sourceSignalId: filters.sourceSignalId });
    if (filters.targetSignalId) qb.andWhere('corr.targetSignalId = :targetSignalId', { targetSignalId: filters.targetSignalId });
    if (filters.minConfidence) qb.andWhere('corr.confidenceScore >= :minConfidence', { minConfidence: filters.minConfidence });

    qb.orderBy('corr.confidenceScore', 'DESC').addOrderBy('corr.createdAt', 'DESC');

    const total = await qb.getCount();
    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const correlations = await qb.getMany();
    return { correlations, total };
  }

  async validateCorrelation(correlationId: string, userId: string, organizationId: string, status: CorrelationStatus): Promise<SignalCorrelation> {
    const correlation = await this.correlationRepo.findOne({ where: { id: correlationId, organizationId } });
    if (!correlation) throw new Error('Correlation not found');

    correlation.status = status;
    correlation.validatedByUserId = userId;
    correlation.validatedAt = new Date();
    return this.correlationRepo.save(correlation);
  }

  // ============================================================
  // Insight Generation
  // ============================================================

  async generateInsights(organizationId: string, correlationIds?: string[]): Promise<CrossModuleInsight[]> {
    const correlations = correlationIds
      ? await this.correlationRepo.findByIds(correlationIds)
      : await this.correlationRepo.find({
          where: { organizationId, status: CorrelationStatus.VALIDATED },
          order: { confidenceScore: 'DESC' },
          take: 50,
        });

    const insights: CrossModuleInsight[] = [];

    for (const correlation of correlations) {
      const insight = await this.createInsightFromCorrelation(correlation, organizationId);
      if (insight) insights.push(insight);
    }

    // Also generate insights from pattern detection
    const patternInsights = await this.generatePatternInsights(organizationId);
    insights.push(...patternInsights);

    // Generate predictive insights
    const predictiveInsights = await this.generatePredictiveInsights(organizationId);
    insights.push(...predictiveInsights);

    this.logger.log(`Generated ${insights.length} insights for ${organizationId}`);
    return insights;
  }

  private async createInsightFromCorrelation(
    correlation: SignalCorrelation,
    organizationId: string
  ): Promise<CrossModuleInsight | null> {
    const sourceSignal = await this.signalRepo.findOne({ where: { id: correlation.sourceSignalId } });
    const targetSignal = await this.signalRepo.findOne({ where: { id: correlation.targetSignalId } });
    if (!sourceSignal || !targetSignal) return null;

    // Determine insight type based on correlation
    let insightType: InsightType;
    let category: InsightCategory;
    let priority: InsightPriority;

    switch (correlation.correlationType) {
      case CorrelationType.CAUSAL:
        insightType = InsightType.CAUSAL_ANALYSIS;
        category = InsightCategory.OPERATIONAL;
        priority = InsightPriority.HIGH;
        break;
      case CorrelationType.STATISTICAL:
        insightType = InsightType.CORRELATION;
        category = InsightCategory.OPERATIONAL;
        priority = InsightPriority.MEDIUM;
        break;
      case CorrelationType.RISK_PROPAGATION:
        insightType = InsightType.RISK_ASSESSMENT;
        category = InsightCategory.RISK;
        priority = InsightPriority.CRITICAL;
        break;
      case CorrelationType.FINANCIAL:
        insightType = InsightType.TREND;
        category = InsightCategory.FINANCIAL;
        priority = InsightPriority.HIGH;
        break;
      case CorrelationType.SUPPLY_CHAIN:
        insightType = InsightType.PATTERN;
        category = InsightCategory.LOGISTICS;
        priority = InsightPriority.HIGH;
        break;
      default:
        insightType = InsightType.CORRELATION;
        category = InsightCategory.OPERATIONAL;
        priority = InsightPriority.MEDIUM;
    }

    // Build impact assessment
    const impactAssessment: Record<InsightImpactDimension, any> = {
      [InsightImpactDimension.FINANCIAL]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
      [InsightImpactDimension.OPERATIONAL]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
      [InsightImpactDimension.RISK]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
      [InsightImpactDimension.COMPLIANCE]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
      [InsightImpactDimension.SUSTAINABILITY]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
      [InsightImpactDimension.STRATEGIC]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
      [InsightImpactDimension.CUSTOMER]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
      [InsightImpactDimension.EMPLOYEE]: { score: 0, confidence: 0.5, description: '', estimatedValue: 0, currency: 'USD' },
    };

    // Populate based on signal modules
    const moduleImpacts = this.getModuleImpacts(sourceSignal.sourceModule, targetSignal.sourceModule);
    for (const [dimension, impact] of Object.entries(moduleImpacts)) {
      impactAssessment[dimension as InsightImpactDimension] = impact;
    }

    const insight = this.insightRepo.create({
      organizationId,
      insightType,
      category,
      priority,
      status: InsightStatus.GENERATED,
      title: `Cross-Module ${insightType.replace('_', ' ')}: ${sourceSignal.sourceModule} ↔ ${targetSignal.sourceModule}`,
      description: correlation.description || `Correlation detected between ${sourceSignal.title} and ${targetSignal.title}`,
      executiveSummary: `A ${correlation.correlationType} correlation (confidence: ${(correlation.confidenceScore * 100).toFixed(0)}%) was detected between ${sourceSignal.sourceModule} and ${targetSignal.sourceModule} modules. This suggests ${correlation.businessImpact || 'potential cross-module impact'}.`,
      correlationId: correlation.id,
      primarySignalId: sourceSignal.id,
      supportingSignalIds: [targetSignal.id],
      affectedEntities: [
        { entityType: sourceSignal.entityType || 'unknown', entityId: sourceSignal.entityId || '', impactLevel: 'high', impactDescription: sourceSignal.title },
        { entityType: targetSignal.entityType || 'unknown', entityId: targetSignal.entityId || '', impactLevel: 'high', impactDescription: targetSignal.title },
      ],
      impactAssessment,
      evidence: { correlation: correlation.evidence, sourceSignal: sourceSignal.payload, targetSignal: targetSignal.payload },
      methodology: { correlationType: correlation.correlationType, confidence: correlation.confidenceScore },
      recommendedActions: correlation.recommendedActions?.map(a => ({
        action: a,
        description: a,
        priority: priority,
        estimatedEffort: 'medium' as const,
        estimatedImpact: 'high' as const,
        ownerRole: 'operations_manager',
        deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        dependencies: [],
        kpis: ['resolution_time', 'impact_reduction'],
      })) || [],
      confidenceScore: correlation.confidenceScore,
      generatedBy: 'system',
      isAutomated: true,
      generationRuleId: correlation.detectionRuleId,
    });

    return this.insightRepo.save(insight);
  }

  private getModuleImpacts(module1: SignalSourceModule, module2: SignalSourceModule): Record<string, any> {
    const impacts: Record<string, any> = {};

    const moduleImpactMap: Record<SignalSourceModule, Partial<Record<InsightImpactDimension, any>>> = {
      [SignalSourceModule.PROCUREMENT]: {
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.8, description: 'Procurement spend impact', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.OPERATIONAL]: { score: 40, confidence: 0.8, description: 'Supply continuity risk', estimatedValue: 50000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 35, confidence: 0.7, description: 'Supplier dependency risk', estimatedValue: 75000, currency: 'USD' },
      },
      [SignalSourceModule.INVENTORY]: {
        [InsightImpactDimension.FINANCIAL]: { score: 25, confidence: 0.7, description: 'Inventory carrying cost', estimatedValue: 50000, currency: 'USD' },
        [InsightImpactDimension.OPERATIONAL]: { score: 50, confidence: 0.9, description: 'Stockout/overstock risk', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 30, confidence: 0.7, description: 'Supply chain disruption', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.FINANCE]: {
        [InsightImpactDimension.FINANCIAL]: { score: 60, confidence: 0.9, description: 'Direct financial impact', estimatedValue: 500000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 40, confidence: 0.8, description: 'Financial risk exposure', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.COMPLIANCE]: { score: 30, confidence: 0.7, description: 'Regulatory compliance', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.SUPPLY_CHAIN]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 50, confidence: 0.8, description: 'End-to-end supply chain impact', estimatedValue: 300000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 45, confidence: 0.8, description: 'Supply chain resilience', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Logistics cost impact', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.QUALITY]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 40, confidence: 0.8, description: 'Quality process impact', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 40, confidence: 0.8, description: 'Product quality risk', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.COMPLIANCE]: { score: 50, confidence: 0.9, description: 'Regulatory compliance', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.CUSTOMER]: { score: 35, confidence: 0.7, description: 'Customer satisfaction impact', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.RISK]: {
        [InsightImpactDimension.RISK]: { score: 60, confidence: 0.9, description: 'Enterprise risk exposure', estimatedValue: 500000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 40, confidence: 0.8, description: 'Risk-adjusted financial impact', estimatedValue: 300000, currency: 'USD' },
        [InsightImpactDimension.STRATEGIC]: { score: 35, confidence: 0.7, description: 'Strategic risk implications', estimatedValue: 200000, currency: 'USD' },
      },
      [SignalSourceModule.SUPPLIER]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 35, confidence: 0.8, description: 'Supplier performance impact', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 45, confidence: 0.8, description: 'Supplier concentration risk', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.7, description: 'Supplier cost impact', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.LOGISTICS]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 45, confidence: 0.8, description: 'Logistics disruption', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Transport cost impact', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 30, confidence: 0.7, description: 'Delivery reliability risk', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.PRODUCTION]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 50, confidence: 0.8, description: 'Production schedule impact', estimatedValue: 300000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 40, confidence: 0.7, description: 'Manufacturing cost impact', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 35, confidence: 0.7, description: 'Product quality impact', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.SALES]: {
        [InsightImpactDimension.FINANCIAL]: { score: 50, confidence: 0.8, description: 'Revenue impact', estimatedValue: 500000, currency: 'USD' },
        [InsightImpactDimension.CUSTOMER]: { score: 40, confidence: 0.8, description: 'Customer relationship impact', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.STRATEGIC]: { score: 35, confidence: 0.7, description: 'Market position impact', estimatedValue: 300000, currency: 'USD' },
      },
      [SignalSourceModule.CRM]: {
        [InsightImpactDimension.CUSTOMER]: { score: 50, confidence: 0.8, description: 'Customer engagement impact', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Lifetime value impact', estimatedValue: 300000, currency: 'USD' },
        [InsightImpactDimension.STRATEGIC]: { score: 30, confidence: 0.7, description: 'Market intelligence', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.COMPLIANCE]: {
        [InsightImpactDimension.COMPLIANCE]: { score: 60, confidence: 0.9, description: 'Regulatory compliance risk', estimatedValue: 500000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 50, confidence: 0.8, description: 'Legal/regulatory risk', estimatedValue: 400000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 40, confidence: 0.7, description: 'Compliance cost impact', estimatedValue: 200000, currency: 'USD' },
      },
      [SignalSourceModule.ESG]: {
        [InsightImpactDimension.SUSTAINABILITY]: { score: 60, confidence: 0.9, description: 'ESG performance impact', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 35, confidence: 0.7, description: 'Reputational risk', estimatedValue: 300000, currency: 'USD' },
        [InsightImpactDimension.COMPLIANCE]: { score: 40, confidence: 0.8, description: 'Regulatory compliance', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.WAREHOUSE]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 45, confidence: 0.8, description: 'Warehouse operations impact', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.7, description: 'Storage cost impact', estimatedValue: 80000, currency: 'USD' },
      },
      [SignalSourceModule.TRANSPORT]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 40, confidence: 0.8, description: 'Transport operations', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Freight cost impact', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.CUSTOMS]: {
        [InsightImpactDimension.COMPLIANCE]: { score: 50, confidence: 0.8, description: 'Customs compliance', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Duty/tax impact', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.OPERATIONAL]: { score: 30, confidence: 0.7, description: 'Clearance delays', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.TREASURY]: {
        [InsightImpactDimension.FINANCIAL]: { score: 55, confidence: 0.9, description: 'Cash/liquidity impact', estimatedValue: 400000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 45, confidence: 0.8, description: 'Financial risk', estimatedValue: 300000, currency: 'USD' },
      },
      [SignalSourceModule.CONTRACTS]: {
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.8, description: 'Contract value impact', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 40, confidence: 0.8, description: 'Contractual risk', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.COMPLIANCE]: { score: 35, confidence: 0.7, description: 'Contract compliance', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.WORKFORCE]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 35, confidence: 0.7, description: 'Workforce productivity', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.7, description: 'Labor cost impact', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.EMPLOYEE]: { score: 40, confidence: 0.8, description: 'Employee experience', estimatedValue: 80000, currency: 'USD' },
      },
      [SignalSourceModule.MAINTENANCE]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 45, confidence: 0.8, description: 'Equipment availability', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Maintenance cost', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 30, confidence: 0.7, description: 'Failure risk', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.FLEET]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 40, confidence: 0.8, description: 'Fleet utilization', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Fleet cost', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.ASSET]: {
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.7, description: 'Asset value impact', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.OPERATIONAL]: { score: 35, confidence: 0.7, description: 'Asset performance', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.PROJECT]: {
        [InsightImpactDimension.FINANCIAL]: { score: 35, confidence: 0.7, description: 'Project budget impact', estimatedValue: 200000, currency: 'USD' },
        [InsightImpactDimension.OPERATIONAL]: { score: 40, confidence: 0.8, description: 'Project timeline', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.STRATEGIC]: { score: 35, confidence: 0.7, description: 'Strategic project impact', estimatedValue: 300000, currency: 'USD' },
      },
      [SignalSourceModule.MARKETING]: {
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.7, description: 'Marketing ROI', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.CUSTOMER]: { score: 40, confidence: 0.8, description: 'Customer acquisition', estimatedValue: 200000, currency: 'USD' },
      },
      [SignalSourceModule.CUSTOMER_SUCCESS]: {
        [InsightImpactDimension.CUSTOMER]: { score: 50, confidence: 0.8, description: 'Customer retention', estimatedValue: 300000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 40, confidence: 0.7, description: 'Expansion revenue', estimatedValue: 200000, currency: 'USD' },
      },
      [SignalSourceModule.AI_INTELLIGENCE]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 30, confidence: 0.7, description: 'AI model performance', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.STRATEGIC]: { score: 35, confidence: 0.7, description: 'AI-driven insights', estimatedValue: 200000, currency: 'USD' },
      },
      [SignalSourceModule.ANALYTICS]: {
        [InsightImpactDimension.STRATEGIC]: { score: 35, confidence: 0.7, description: 'Analytics insights', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.OPERATIONAL]: { score: 30, confidence: 0.7, description: 'Data-driven decisions', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.AUTOMATION]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 35, confidence: 0.7, description: 'Process automation', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.7, description: 'Automation savings', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.INTEGRATION]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 30, confidence: 0.7, description: 'Integration health', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 30, confidence: 0.7, description: 'Integration failure risk', estimatedValue: 150000, currency: 'USD' },
      },
      [SignalSourceModule.WEBHOOK]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 25, confidence: 0.7, description: 'Webhook delivery', estimatedValue: 50000, currency: 'USD' },
      },
      [SignalSourceModule.EVENT_STORE]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 25, confidence: 0.7, description: 'Event processing', estimatedValue: 50000, currency: 'USD' },
      },
      [SignalSourceModule.AUDIT]: {
        [InsightImpactDimension.COMPLIANCE]: { score: 40, confidence: 0.8, description: 'Audit findings', estimatedValue: 150000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 35, confidence: 0.7, description: 'Audit risk', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.SECURITY]: {
        [InsightImpactDimension.RISK]: { score: 50, confidence: 0.9, description: 'Security risk', estimatedValue: 500000, currency: 'USD' },
        [InsightImpactDimension.COMPLIANCE]: { score: 45, confidence: 0.8, description: 'Security compliance', estimatedValue: 200000, currency: 'USD' },
      },
      [SignalSourceModule.NOTIFICATION]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 20, confidence: 0.6, description: 'Notification delivery', estimatedValue: 30000, currency: 'USD' },
      },
      [SignalSourceModule.DOCUMENT]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 25, confidence: 0.7, description: 'Document processing', estimatedValue: 50000, currency: 'USD' },
        [InsightImpactDimension.COMPLIANCE]: { score: 30, confidence: 0.7, description: 'Document compliance', estimatedValue: 80000, currency: 'USD' },
      },
      [SignalSourceModule.CHAT]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 20, confidence: 0.6, description: 'Communication efficiency', estimatedValue: 30000, currency: 'USD' },
      },
      [SignalSourceModule.IOT]: {
        [InsightImpactDimension.OPERATIONAL]: { score: 35, confidence: 0.7, description: 'IoT sensor data', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.RISK]: { score: 30, confidence: 0.7, description: 'IoT security risk', estimatedValue: 100000, currency: 'USD' },
      },
      [SignalSourceModule.BLOCKCHAIN]: {
        [InsightImpactDimension.FINANCIAL]: { score: 30, confidence: 0.7, description: 'Blockchain transaction value', estimatedValue: 100000, currency: 'USD' },
        [InsightImpactDimension.COMPLIANCE]: { score: 35, confidence: 0.7, description: 'Blockchain audit trail', estimatedValue: 80000, currency: 'USD' },
      },
    };

    for (const module of [module1, module2]) {
      const impacts = moduleImpactMap[module];
      if (impacts) {
        for (const [dimension, impact] of Object.entries(impacts)) {
          if (!impacts[dimension as InsightImpactDimension]) continue;
          const existing = impacts[dimension as InsightImpactDimension];
          const current = impacts[dimension as InsightImpactDimension] || { score: 0, confidence: 0, description: '', estimatedValue: 0, currency: 'USD' };
          impacts[dimension as InsightImpactDimension] = {
            score: Math.max(existing.score, current.score),
            confidence: Math.max(existing.confidence, current.confidence),
            description: `${existing.description}; ${current.description}`,
            estimatedValue: existing.estimatedValue + current.estimatedValue,
            currency: 'USD',
          };
        }
      }
    }

    return impacts;
  }

  private async generatePatternInsights(organizationId: string): Promise<CrossModuleInsight[]> {
    // Get recent signals for pattern detection
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const signals = await this.signalRepo.find({
      where: { organizationId, createdAt: MoreThan(since) },
      order: { createdAt: 'ASC' },
    });

    if (signals.length < 10) return [];

    // Convert to time series
    const signalGroups = new Map<string, TimeSeries>();
    for (const signal of signals) {
      if (signal.entityId && signal.payload?.value !== undefined) {
        const key = `${signal.entityType}:${signal.entityId}`;
        if (!signalGroups.has(key)) {
          signalGroups.set(key, {
            entityId: signal.entityId!,
            entityType: signal.entityType || 'unknown',
            metricName: signal.signalType,
            points: [],
          });
        }
        signalGroups.get(key)!.points.push({
          timestamp: signal.createdAt.getTime(),
          value: Number(signal.payload.value),
          metadata: { signalType: signal.signalType, severity: signal.severity },
        });
      }
    }

    const timeSeries = Array.from(signalGroups.values()).filter(ts => ts.points.length >= 10);
    if (timeSeries.length < 2) return [];

    // Detect patterns
    const patterns = detectPatterns(timeSeries, 0.6);
    const insights: CrossModuleInsight[] = [];

    for (const pattern of patterns) {
      const insight = this.insightRepo.create({
        organizationId,
        insightType: pattern.type === 'cycle' ? InsightType.PATTERN :
                     pattern.type === 'trend' ? InsightType.TREND :
                     pattern.type === 'correlation' ? InsightType.CORRELATION : InsightType.PATTERN,
        category: this.mapPatternToCategory(pattern.type),
        priority: pattern.confidence > 0.8 ? InsightPriority.HIGH : InsightPriority.MEDIUM,
        status: InsightStatus.GENERATED,
        title: `Pattern Detected: ${pattern.description}`,
        description: pattern.description,
        executiveSummary: `A ${pattern.type} pattern was detected across ${pattern.entities.length} entities with ${(pattern.confidence * 100).toFixed(0)}% confidence.`,
        affectedEntities: pattern.entities.map(e => ({
          entityType: 'signal',
          entityId: e,
          impactLevel: 'medium' as const,
          impactDescription: `Part of ${pattern.type} pattern`,
        })),
        impactAssessment: {
          [InsightImpactDimension.OPERATIONAL]: { score: 20, confidence: pattern.confidence, description: pattern.description, estimatedValue: 50000, currency: 'USD' },
          [InsightImpactDimension.STRATEGIC]: { score: 15, confidence: pattern.confidence * 0.8, description: 'Pattern-based forecasting opportunity', estimatedValue: 30000, currency: 'USD' },
        },
        evidence: { pattern: pattern.parameters, occurrences: pattern.occurrences },
        methodology: { detectionMethod: 'statistical_pattern_detection', confidence: pattern.confidence },
        recommendedActions: [
          {
            action: `Monitor ${pattern.type} pattern for predictive insights`,
            description: `Track the ${pattern.type} pattern to enable proactive decision making`,
            priority: InsightPriority.MEDIUM,
            estimatedEffort: 'low' as const,
            estimatedImpact: 'medium' as const,
            ownerRole: 'analyst',
            deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
            dependencies: [],
            kpis: ['pattern_stability', 'prediction_accuracy'],
          },
        ],
        confidenceScore: pattern.confidence,
        generatedBy: 'system',
        isAutomated: true,
        generationRuleId: 'pattern_detection',
      });
      insights.push(await this.insightRepo.save(insight));
    }

    return insights;
  }

  private mapPatternToCategory(type: string): InsightCategory {
    switch (type) {
      case 'trend': return InsightCategory.OPERATIONAL;
      case 'cycle': return InsightCategory.OPERATIONAL;
      case 'seasonal': return InsightCategory.OPERATIONAL;
      case 'correlation': return InsightCategory.OPERATIONAL;
      case 'causal': return InsightCategory.RISK;
      default: return InsightCategory.OPERATIONAL;
    }
  }

  private async generatePredictiveInsights(organizationId: string): Promise<CrossModuleInsight[]> {
    // Get deployed models for this organization
    const models = await this.modelRepo.find({
      where: { organizationId, status: PredictiveModelStatus.DEPLOYED, isChampion: true },
    });

    const insights: CrossModuleInsight[] = [];

    for (const model of models) {
      // Generate predictions for key entities
      const predictions = await this.generatePredictionsForModel(model);
      if (predictions.length === 0) continue;

      // Analyze predictions for insights
      const anomalyPredictions = predictions.filter(p => p.prediction.anomalyScore > 0.7);
      const trendPredictions = predictions.filter(p => p.prediction.trend && Math.abs(p.prediction.trend) > 0.1);

      if (anomalyPredictions.length > 0) {
        const insight = this.insightRepo.create({
          organizationId,
          insightType: InsightType.ANOMALY,
          category: this.mapModelTypeToCategory(model.modelType),
          priority: InsightPriority.HIGH,
          status: InsightStatus.GENERATED,
          title: `Predictive Anomaly Alert: ${model.name}`,
          description: `${anomalyPredictions.length} entities show predicted anomaly scores > 0.7 from ${model.name}`,
          executiveSummary: `The ${model.name} model predicts potential anomalies that could impact operations.`,
          affectedEntities: anomalyPredictions.slice(0, 10).map(p => ({
            entityType: p.entityType || 'unknown',
            entityId: p.entityId || '',
            impactLevel: 'high' as const,
            impactDescription: `Predicted anomaly score: ${p.prediction.anomalyScore}`,
          })),
          impactAssessment: {
            [InsightImpactDimension.RISK]: { score: 50, confidence: 0.8, description: 'Predicted anomalies pose operational risk', estimatedValue: 200000, currency: 'USD' },
            [InsightImpactDimension.OPERATIONAL]: { score: 40, confidence: 0.7, description: 'Potential operational disruption', estimatedValue: 150000, currency: 'USD' },
          },
          evidence: { modelId: model.id, predictions: anomalyPredictions.slice(0, 5) },
          methodology: { modelType: model.modelType, modelVersion: model.version },
          recommendedActions: [
            {
              action: 'Investigate predicted anomalies',
              description: 'Review the entities with high anomaly scores and take preventive action',
              priority: InsightPriority.HIGH,
              estimatedEffort: 'medium' as const,
              estimatedImpact: 'high' as const,
              ownerRole: 'operations_manager',
              deadline: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
              dependencies: [],
              kpis: ['anomaly_prevention_rate', 'false_positive_rate'],
            },
          ],
          confidenceScore: 0.75,
          generatedBy: 'ai',
          isAutomated: true,
          generationRuleId: `predictive_${model.modelType}`,
        });
        insights.push(await this.insightRepo.save(insight));
      }
    }

    return insights;
  }

  private mapModelTypeToCategory(type: PredictiveModelType): InsightCategory {
    switch (type) {
      case PredictiveModelType.DEMAND_FORECASTING:
      case PredictiveModelType.INVENTORY_OPTIMIZATION:
      case PredictiveModelType.SPEND_FORECASTING:
        return InsightCategory.OPERATIONAL;
      case PredictiveModelType.SUPPLIER_RISK:
      case PredictiveModelType.FRAUD_DETECTION:
      case PredictiveModelType.ANOMALY_DETECTION:
      case PredictiveModelType.RISK_SCORING:
      case PredictiveModelType.CREDIT_SCORING:
      case PredictiveModelType.COMPLIANCE_RISK:
        return InsightCategory.RISK;
      case PredictiveModelType.PRICE_PREDICTION:
      case PredictiveModelType.CASH_FLOW_FORECASTING:
      case PredictiveModelType.REVENUE_FORECASTING:
        return InsightCategory.FINANCIAL;
      case PredictiveModelType.CHURN_PREDICTION:
      case PredictiveModelType.QUALITY_PREDICTION:
        return InsightCategory.CUSTOMER;
      case PredictiveModelType.MAINTENANCE_PREDICTION:
      case PredictiveModelType.YIELD_PREDICTION:
      case PredictiveModelType.CAPACITY_PLANNING:
        return InsightCategory.OPERATIONAL;
      case PredictiveModelType.ESG_SCORING:
      case PredictiveModelType.CARBON_FOOTPRINT:
      case PredictiveModelType.SUSTAINABILITY_PREDICTION:
        return InsightCategory.ESG;
      default:
        return InsightCategory.OPERATIONAL;
    }
  }

  async getInsights(
    organizationId: string,
    filters: {
      insightType?: InsightType;
      category?: InsightCategory;
      priority?: InsightPriority;
      status?: InsightStatus;
      correlationId?: string;
      limit?: number;
      offset?: number;
    } = {},
  ): Promise<{ insights: CrossModuleInsight[]; total: number }> {
    const qb = this.insightRepo.createQueryBuilder('insight')
      .where('insight.organizationId = :organizationId', { organizationId })
      .leftJoinAndSelect('insight.actions', 'actions');

    if (filters.insightType) qb.andWhere('insight.insightType = :insightType', { insightType: filters.insightType });
    if (filters.category) qb.andWhere('insight.category = :category', { category: filters.category });
    if (filters.priority) qb.andWhere('insight.priority = :priority', { priority: filters.priority });
    if (filters.status) qb.andWhere('insight.status = :status', { status: filters.status });
    if (filters.correlationId) qb.andWhere('insight.correlationId = :correlationId', { correlationId: filters.correlationId });

    qb.orderBy('insight.priority', 'DESC')
      .addOrderBy('insight.confidenceScore', 'DESC')
      .addOrderBy('insight.createdAt', 'DESC');

    const total = await qb.getCount();
    if (filters.limit) qb.take(filters.limit);
    if (filters.offset) qb.skip(filters.offset);

    const insights = await qb.getMany();
    return { insights, total };
  }

  async updateInsightStatus(insightId: string, status: InsightStatus, userId: string, organizationId: string, notes?: string): Promise<CrossModuleInsight> {
    const insight = await this.insightRepo.findOne({ where: { id: insightId, organizationId } });
    if (!insight) throw new Error('Insight not found');

    insight.status = status;
    if (status === InsightStatus.REVIEWED) {
      insight.reviewedByUserId = userId;
      insight.reviewedAt = new Date();
      insight.reviewNotes = notes;
    } else if (status === InsightStatus.APPROVED) {
      insight.approvedByUserId = userId;
      insight.approvedAt = new Date();
    } else if (status === InsightStatus.ACTIONED) {
      insight.actionCount++;
    }

    return this.insightRepo.save(insight);
  }

  async createInsightAction(
    insightId: string,
    action: {
      title: string;
      description?: string;
      priority: InsightPriority;
      assignedToUserId?: string;
      dueDate?: Date;
      createdByUserId: string;
    },
    organizationId: string
  ): Promise<InsightAction> {
    const insight = await this.insightRepo.findOne({ where: { id: insightId, organizationId } });
    if (!insight) throw new Error('Insight not found');

    const newAction = this.insightActionRepo.create({
      organizationId,
      insightId,
      ...action,
      status: 'pending',
    });

    return this.insightActionRepo.save(newAction);
  }

  // ============================================================
  // Knowledge Graph
  // ============================================================

  async rebuildKnowledgeGraph(organizationId?: string): Promise<void> {
    const orgs = organizationId
      ? [await this.orgRepo.findOne({ where: { id: organizationId } })].filter(Boolean) as Organization[]
      : await this.orgRepo.find();

    for (const org of orgs) {
      await this.buildOrganizationKnowledgeGraph(org.id);
    }
  }

  private async buildOrganizationKnowledgeGraph(organizationId: string): Promise<void> {
    this.logger.log(`Building knowledge graph for organization ${organizationId}`);

    // Clear existing graph
    await this.kgEdgeRepo.delete({ organizationId });
    await this.kgNodeRepo.delete({ organizationId });

    // Build nodes from various entities
    const nodes: Partial<KnowledgeGraphNode>[] = [];
    const edges: Partial<KnowledgeGraphEdge>[] = [];

    // Add organization node
    nodes.push({
      organizationId,
      nodeType: GraphNodeType.ORGANIZATION,
      entityType: 'organization',
      entityId: organizationId,
      name: (await this.orgRepo.findOne({ where: { id: organizationId } }))?.name || 'Organization',
      status: GraphNodeStatus.ACTIVE,
      properties: { isRoot: true },
    });

    // Add supplier nodes
    const suppliers = await this.getSuppliersForGraph(organizationId);
    for (const supplier of suppliers) {
      nodes.push({
        organizationId,
        nodeType: GraphNodeType.SUPPLIER,
        entityType: 'supplier',
        entityId: supplier.id,
        name: supplier.name,
        status: GraphNodeStatus.ACTIVE,
        properties: { riskScore: supplier.riskScore, spend: supplier.spend },
      });

      // Organization -> Supplier edge
      edges.push({
        organizationId,
        sourceNodeId: '', // Will be filled after node creation
        targetNodeId: '',
        edgeType: GraphEdgeType.SUPPLIES_TO,
        weight: supplier.spend / 1000000, // Normalize
        properties: { relationship: 'supplier' },
      });
    }

    // Add product nodes
    const products = await this.getProductsForGraph(organizationId);
    for (const product of products) {
      nodes.push({
        organizationId,
        nodeType: GraphNodeType.PRODUCT,
        entityType: 'product',
        entityId: product.id,
        name: product.name,
        status: GraphNodeStatus.ACTIVE,
        properties: { category: product.category, revenue: product.revenue },
      });
    }

    // Add purchase order nodes and edges
    const pos = await this.getPOsForGraph(organizationId);
    for (const po of pos) {
      nodes.push({
        organizationId,
        nodeType: GraphNodeType.PURCHASE_ORDER,
        entityType: 'purchase_order',
        entityId: po.id,
        name: `PO-${po.orderNumber}`,
        status: GraphNodeStatus.ACTIVE,
        properties: { amount: po.amount, status: po.status },
      });
    }

    // Save nodes first
    const savedNodes = await this.kgNodeRepo.save(nodes.map(n => this.kgNodeRepo.create(n)));

    // Create node ID map
    const nodeIdMap = new Map<string, string>();
    for (const node of savedNodes) {
      const key = `${node.entityType}:${node.entityId}`;
      nodeIdMap.set(key, node.id);
    }

    // Build edges with correct node IDs
    const finalEdges: Partial<KnowledgeGraphEdge>[] = [];

    // Organization -> Supplier
    const orgNodeId = nodeIdMap.get(`organization:${organizationId}`);
    for (const supplier of suppliers) {
      const supplierNodeId = nodeIdMap.get(`supplier:${supplier.id}`);
      if (orgNodeId && supplierNodeId) {
        finalEdges.push({
          organizationId,
          sourceNodeId: orgNodeId,
          targetNodeId: supplierNodeId,
          edgeType: GraphEdgeType.SUPPLIES_TO,
          weight: supplier.spend / 1000000,
          properties: { relationship: 'supplier', spend: supplier.spend },
        });
      }
    }

    // Supplier -> Product (supplier provides product)
    for (const product of products) {
      // Would need supplier-product mapping
    }

    // Organization -> PO
    for (const po of pos) {
      const poNodeId = nodeIdMap.get(`purchase_order:${po.id}`);
      if (orgNodeId && poNodeId) {
        finalEdges.push({
          organizationId,
          sourceNodeId: orgNodeId,
          targetNodeId: poNodeId,
          edgeType: GraphEdgeType.HAS_PURCHASE_ORDER,
          weight: po.amount / 1000000,
          properties: { orderNumber: po.orderNumber, status: po.status },
        });
      }
    }

    // Supplier -> PO
    for (const po of pos) {
      const poNodeId = nodeIdMap.get(`purchase_order:${po.id}`);
      const supplierNodeId = nodeIdMap.get(`supplier:${po.supplierId}`);
      if (supplierNodeId && poNodeId) {
        finalEdges.push({
          organizationId,
          sourceNodeId: supplierNodeId,
          targetNodeId: poNodeId,
          edgeType: GraphEdgeType.HAS_PURCHASE_ORDER,
          weight: po.amount / 1000000,
          properties: { orderNumber: po.orderNumber },
        });
      }
    }

    // Add cross-module correlations as edges
    const correlations = await this.correlationRepo.find({
      where: { organizationId, status: CorrelationStatus.VALIDATED, confidenceScore: MoreThan(0.7) },
    });

    for (const corr of correlations) {
      const sourceSignal = await this.signalRepo.findOne({ where: { id: corr.sourceSignalId } });
      const targetSignal = await this.signalRepo.findOne({ where: { id: corr.targetSignalId } });
      if (sourceSignal && targetSignal && sourceSignal.entityId && targetSignal.entityId) {
        const sourceNodeId = nodeIdMap.get(`${sourceSignal.entityType}:${sourceSignal.entityId}`);
        const targetNodeId = nodeIdMap.get(`${targetSignal.entityType}:${targetSignal.entityId}`);
        if (sourceNodeId && targetNodeId && sourceNodeId !== targetNodeId) {
          finalEdges.push({
            organizationId,
            sourceNodeId,
            targetNodeId,
            edgeType: GraphEdgeType.CORRELATES_WITH,
            weight: corr.confidenceScore,
            properties: { correlationId: corr.id, correlationType: corr.correlationType, strength: corr.strength },
          });
        }
      }
    }

    // Save edges
    await this.kgEdgeRepo.save(finalEdges.map(e => this.kgEdgeRepo.create(e)));

    // Update node degrees
    await this.updateNodeDegrees(organizationId);

    // Detect communities
    await this.detectCommunities(organizationId);

    this.logger.log(`Knowledge graph built for ${organizationId}: ${savedNodes.length} nodes, ${finalEdges.length} edges`);
  }

  private async updateNodeDegrees(organizationId: string): Promise<void> {
    const nodes = await this.kgNodeRepo.find({ where: { organizationId } });
    const edges = await this.kgEdgeRepo.find({ where: { organizationId, isActive: true } });

    const inDegree = new Map<string, number>();
    const outDegree = new Map<string, number>();

    for (const edge of edges) {
      outDegree.set(edge.sourceNodeId, (outDegree.get(edge.sourceNodeId) || 0) + 1);
      inDegree.set(edge.targetNodeId, (inDegree.get(edge.targetNodeId) || 0) + 1);
    }

    for (const node of nodes) {
      node.inDegree = inDegree.get(node.id) || 0;
      node.outDegree = outDegree.get(node.id) || 0;
      node.totalDegree = node.inDegree + node.outDegree;
    }

    await this.kgNodeRepo.save(nodes);
  }

  private async detectCommunities(organizationId: string): Promise<void> {
    const nodes = await this.kgNodeRepo.find({ where: { organizationId } });
    const edges = await this.kgEdgeRepo.find({ where: { organizationId, isActive: true } });

    if (nodes.length === 0) return;

    const graphNodes: GraphNode[] = nodes.map(n => ({
      id: n.id,
      type: n.nodeType,
      properties: n.properties,
    }));

    const graphEdges: GraphEdge[] = edges.map(e => ({
      source: e.sourceNodeId,
      target: e.targetNodeId,
      type: e.edgeType,
      weight: e.weight,
      properties: e.properties,
    }));

    const graph = buildGraph(graphNodes, graphEdges);
    const communities = louvainCommunities(graph);

    // Save communities
    const communityMap = new Map<number, string[]>();
    for (const [nodeId, commId] of communities) {
      if (!communityMap.has(commId)) communityMap.set(commId, []);
      communityMap.get(commId)!.push(nodeId);
    }

    for (const [commId, nodeIds] of communityMap) {
      const community = this.kgCommunityRepo.create({
        organizationId,
        name: `Community ${commId}`,
        description: `Auto-detected community with ${nodeIds.length} nodes`,
        algorithm: 'louvain',
        nodeIds,
        modularity: 0.5, // Would calculate actual modularity
        size: nodeIds.length,
      });
      await this.kgCommunityRepo.save(community);
    }
  }

  async getKnowledgeGraph(
    organizationId: string,
    options: {
      nodeTypes?: GraphNodeType[];
      edgeTypes?: GraphEdgeType[];
      maxNodes?: number;
      maxEdges?: number;
    } = {},
  ): Promise<{ nodes: KnowledgeGraphNode[]; edges: KnowledgeGraphEdge[] }> {
    const qbNodes = this.kgNodeRepo.createQueryBuilder('node')
      .where('node.organizationId = :organizationId', { organizationId });

    if (options.nodeTypes?.length) qbNodes.andWhere('node.nodeType IN (:...nodeTypes)', { nodeTypes: options.nodeTypes });
    if (options.maxNodes) qbNodes.take(options.maxNodes);

    const nodes = await qbNodes.getMany();

    const nodeIds = nodes.map(n => n.id);
    const qbEdges = this.kgEdgeRepo.createQueryBuilder('edge')
      .where('edge.organizationId = :organizationId', { organizationId })
      .andWhere('edge.sourceNodeId IN (:...nodeIds)', { nodeIds })
      .andWhere('edge.targetNodeId IN (:...nodeIds)', { nodeIds });

    if (options.edgeTypes?.length) qbEdges.andWhere('edge.edgeType IN (:...edgeTypes)', { edgeTypes: options.edgeTypes });
    if (options.maxEdges) qbEdges.take(options.maxEdges);

    const edges = await qbEdges.getMany();

    return { nodes, edges };
  }

  async findPath(
    organizationId: string,
    sourceNodeId: string,
    targetNodeId: string,
    algorithm: 'shortest' | 'all' = 'shortest',
  ): Promise<GraphTraversalPath | null> {
    const nodes = await this.kgNodeRepo.find({ where: { organizationId } });
    const edges = await this.kgEdgeRepo.find({ where: { organizationId, isActive: true } });

    const graphNodes: GraphNode[] = nodes.map(n => ({ id: n.id, type: n.nodeType, properties: n.properties }));
    const graphEdges: GraphEdge[] = edges.map(e => ({ source: e.sourceNodeId, target: e.targetNodeId, type: e.edgeType, weight: e.weight, properties: e.properties }));

    const graph = buildGraph(graphNodes, graphEdges);
    const result = shortestPath(graph, sourceNodeId, targetNodeId);

    if (!result) return null;

    const path = this.kgPathRepo.create({
      organizationId,
      sourceNodeId,
      targetNodeId,
      algorithm: 'dijkstra',
      path: result.path.map((nodeId, i) => ({
        nodeId,
        edgeId: i > 0 ? `${result.path[i-1]}->${nodeId}` : '',
        edgeType: i > 0 ? (edges.find(e => e.sourceNodeId === result.path[i-1] && e.targetNodeId === nodeId)?.edgeType || '') : '',
        weight: i > 0 ? (edges.find(e => e.sourceNodeId === result.path[i-1] && e.targetNodeId === nodeId)?.weight || 1) : 0,
      })),
      totalWeight: result.distance,
      hopCount: result.path.length - 1,
    });

    return this.kgPathRepo.save(path);
  }

  async computeCentrality(organizationId: string): Promise<Map<string, number>> {
    const nodes = await this.kgNodeRepo.find({ where: { organizationId } });
    const edges = await this.kgEdgeRepo.find({ where: { organizationId, isActive: true } });

    const graphNodes: GraphNode[] = nodes.map(n => ({ id: n.id, type: n.nodeType, properties: n.properties }));
    const graphEdges: GraphEdge[] = edges.map(e => ({ source: e.sourceNodeId, target: e.targetNodeId, type: e.edgeType, weight: e.weight, properties: e.properties }));

    const graph = buildGraph(graphNodes, graphEdges);
    return pageRank(graph);
  }

  // ============================================================
  // Predictive Intelligence
  // ============================================================

  async createPredictiveModel(
    organizationId: string,
    model: Partial<PredictiveModel>,
    userId: string
  ): Promise<PredictiveModel> {
    const newModel = this.modelRepo.create({
      organizationId,
      ...model,
      status: PredictiveModelStatus.DRAFT,
      trainedByUserId: userId,
    });
    return this.modelRepo.save(newModel);
  }

  async trainModel(modelId: string, userId: string, organizationId: string): Promise<ModelTrainingRun> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organizationId } });
    if (!model) throw new Error('Model not found');

    const run = this.trainingRunRepo.create({
      organizationId,
      modelId,
      runId: `RUN-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${Math.random().toString(36).slice(2,6).toUpperCase()}`,
      status: 'running',
      hyperparameters: model.hyperparameters,
      triggeredByUserId: userId,
      startedAt: new Date(),
    });

    await this.trainingRunRepo.save(run);
    model.status = PredictiveModelStatus.TRAINING;
    await this.modelRepo.save(model);

    // In production, this would trigger actual training
    // For now, simulate completion
    setTimeout(async () => {
      run.status = 'completed';
      run.completedAt = new Date();
      run.durationSeconds = 300;
      run.metrics = { accuracy: 0.85, f1: 0.82, rmse: 0.15 };
      run.artifactPath = `/models/${modelId}/${run.runId}/model.pkl`;
      await this.trainingRunRepo.save(run);

      model.status = PredictiveModelStatus.TRAINED;
      model.trainedAt = new Date();
      model.trainedByUserId = userId;
      model.performanceMetrics = run.metrics;
      model.trainingRunCount++;
      await this.modelRepo.save(model);
    }, 1000);

    return run;
  }

  async deployModel(modelId: string, userId: string, organizationId: string): Promise<PredictiveModel> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organizationId } });
    if (!model) throw new Error('Model not found');
    if (model.status !== PredictiveModelStatus.TRAINED && model.status !== PredictiveModelStatus.VALIDATED) {
      throw new Error('Model must be trained and validated before deployment');
    }

    model.status = PredictiveModelStatus.DEPLOYING;
    await this.modelRepo.save(model);

    // Simulate deployment
    setTimeout(async () => {
      model.status = PredictiveModelStatus.DEPLOYED;
      model.deployedAt = new Date();
      model.deployedByUserId = userId;
      model.isChampion = true;
      await this.modelRepo.save(model);
    }, 500);

    return model;
  }

  async generatePredictions(
    modelId: string,
    inputs: Array<{ entityType: string; entityId: string; features: Record<string, any> }>,
    organizationId: string,
    userId?: string
  ): Promise<ModelPrediction[]> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organizationId } });
    if (!model) throw new Error('Model not found');
    if (model.status !== PredictiveModelStatus.DEPLOYED) throw new Error('Model not deployed');

    const predictions: ModelPrediction[] = [];

    for (const input of inputs) {
      // In production, call actual model inference
      // For now, generate mock predictions
      const prediction = this.predictionRepo.create({
        organizationId,
        modelId,
        entityType: input.entityType,
        entityId: input.entityId,
        inputFeatures: input.features,
        prediction: {
          value: Math.random() * 100,
          trend: (Math.random() - 0.5) * 0.2,
          anomalyScore: Math.random() * 0.3,
        },
        confidenceScore: 0.7 + Math.random() * 0.25,
        predictionTimestamp: new Date(),
        requestedBy: 'api',
        requestedByUserId: userId,
        latencyMs: 50 + Math.random() * 100,
      });

      predictions.push(await this.predictionRepo.save(prediction));
    }

    model.predictionCount += predictions.length;
    await this.modelRepo.save(model);

    return predictions;
  }

  private async generatePredictionsForModel(model: PredictiveModel): Promise<ModelPrediction[]> {
    // Get recent predictions for this model
    return this.predictionRepo.find({
      where: { modelId: model.id },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async runScenario(
    modelId: string,
    scenario: Partial<PredictionScenario>,
    userId: string,
    organizationId: string
  ): Promise<PredictionScenario> {
    const model = await this.modelRepo.findOne({ where: { id: modelId, organizationId } });
    if (!model) throw new Error('Model not found');

    const newScenario = this.scenarioRepo.create({
      organizationId,
      modelId,
      ...scenario,
      createdByUserId: userId,
    });

    // Simulate scenario execution
    setTimeout(async () => {
      newScenario.executedAt = new Date();
      newScenario.executionTimeMs = 1000;
      newScenario.results = { predictedValue: Math.random() * 1000, confidence: 0.8 };
      newScenario.sensitivityAnalysis = { keyDrivers: ['factor1', 'factor2'] };
      await this.scenarioRepo.save(newScenario);
    }, 500);

    return this.scenarioRepo.save(newScenario);
  }

  async runOptimization(
    organizationId: string,
    job: Partial<OptimizationJob>,
    userId: string
  ): Promise<OptimizationJob> {
    const newJob = this.optimizationRepo.create({
      organizationId,
      ...job,
      status: 'running',
      submittedByUserId: userId,
      startedAt: new Date(),
    });

    await this.optimizationRepo.save(newJob);

    // Simulate optimization
    setTimeout(async () => {
      newJob.status = 'completed';
      newJob.completedAt = new Date();
      newJob.durationSeconds = 60;
      newJob.bestSolution = { variables: { x1: 10, x2: 20 }, objective: 1000 };
      newJob.bestObjectiveValue = 1000;
      newJob.currentIteration = 100;
      await this.optimizationRepo.save(newJob);
    }, 1000);

    return newJob;
  }

  // ============================================================
  // Autonomous Agents
  // ============================================================

  async createAgent(
    organizationId: string,
    agent: Partial<AutonomousAgent>,
    userId: string
  ): Promise<AutonomousAgent> {
    const newAgent = this.agentRepo.create({
      organizationId,
      ...agent,
      status: AgentStatus.DRAFT,
      createdByUserId: userId,
      capabilities: agent.capabilities || [],
    });
    return this.agentRepo.save(newAgent);
  }

  async deployAgent(agentId: string, userId: string, organizationId: string): Promise<AutonomousAgent> {
    const agent = await this.agentRepo.findOne({ where: { id: agentId, organizationId } });
    if (!agent) throw new Error('Agent not found');

    agent.status = AgentStatus.ACTIVE;
    agent.deployedByUserId = userId;
    agent.deployedAt = new Date();
    return this.agentRepo.save(agent);
  }

  async executeAgent(
    agentId: string,
    trigger: { type: AgentTriggerType; payload: Record<string, any>; triggerId?: string },
    organizationId: string,
    userId?: string
  ): Promise<AgentExecution> {
    const agent = await this.agentRepo.findOne({ where: { id: agentId, organizationId } });
    if (!agent) throw new Error('Agent not found');
    if (agent.status !== AgentStatus.ACTIVE) throw new Error('Agent not active');

    const execution = this.executionRepo.create({
      organizationId,
      agentId,
      triggerType: trigger.type,
      triggerId: trigger.triggerId,
      triggerPayload: trigger.payload,
      status: AgentExecutionStatus.RUNNING,
      input: trigger.payload,
      initiatedByUserId: userId,
      startedAt: new Date(),
      correlationId: trigger.payload.correlationId,
    });

    await this.executionRepo.save(execution);

    // Execute agent logic (simplified)
    setTimeout(async () => {
      try {
        // In production, this would call LLM, execute tools, etc.
        const result = await this.runAgentLogic(agent, trigger.payload);
        execution.status = AgentExecutionStatus.COMPLETED;
        execution.output = result.output;
        execution.intermediateSteps = result.steps;
        execution.toolCalls = result.toolCalls;
        execution.signalsCreated = result.signalsCreated;
        execution.insightsGenerated = result.insightsGenerated;
        execution.completedAt = new Date();
        execution.durationMs = Date.now() - execution.startedAt!.getTime();
        await this.executionRepo.save(execution);

        agent.executionCount++;
        agent.successCount++;
        agent.lastExecutedAt = new Date();
        agent.successRate = agent.successCount / agent.executionCount;
        await this.agentRepo.save(agent);
      } catch (error) {
        execution.status = AgentExecutionStatus.FAILED;
        execution.errorMessage = error.message;
        execution.completedAt = new Date();
        await this.executionRepo.save(execution);

        agent.failureCount++;
        agent.successRate = agent.successCount / agent.executionCount;
        await this.agentRepo.save(agent);
      }
    }, 100);

    return execution;
  }

  private async runAgentLogic(
    agent: AutonomousAgent,
    input: Record<string, any>
  ): Promise<{
    output: Record<string, any>;
    steps: any[];
    toolCalls: any[];
    signalsCreated: string[];
    insightsGenerated: string[];
  }> {
    // Simplified agent execution - in production would use LLM orchestration
    const steps = [];
    const toolCalls = [];
    const signalsCreated: string[] = [];
    const insightsGenerated: string[] = [];

    // Example: Signal collector agent
    if (agent.agentType === AgentType.SIGNAL_COLLECTOR) {
      // Collect signals from various modules
      steps.push({ step: 1, action: 'collect_signals', status: 'completed', durationMs: 50 });
    }

    return {
      output: { status: 'completed', collected: signalsCreated.length },
      steps,
      toolCalls,
      signalsCreated,
      insightsGenerated,
    };
  }

  private async checkAgentTriggers(signal: CrossModuleSignal): Promise<void> {
    const agents = await this.agentRepo.find({
      where: {
        organizationId: signal.organizationId,
        status: AgentStatus.ACTIVE,
      },
    });

    for (const agent of agents) {
      if (this.shouldTriggerAgent(agent, signal)) {
        await this.executeAgent(agent.id, {
          type: AgentTriggerType.SIGNAL_THRESHOLD,
          payload: { signalId: signal.id, signalType: signal.signalType, severity: signal.severity },
          triggerId: signal.id,
        }, signal.organizationId);
      }
    }
  }

  private shouldTriggerAgent(agent: AutonomousAgent, signal: CrossModuleSignal): boolean {
    if (!agent.signalFilters) return false;

    const filters = agent.signalFilters;
    if (filters.sourceModules && !filters.sourceModules.includes(signal.sourceModule)) return false;
    if (filters.signalTypes && !filters.signalTypes.includes(signal.signalType)) return false;
    if (filters.severities && !filters.severities.includes(signal.severity)) return false;
    if (filters.entityTypes && signal.entityType && !filters.entityTypes.includes(signal.entityType)) return false;

    return true;
  }

  async createAgentChain(
    organizationId: string,
    chain: Partial<AgentChain>,
    userId: string
  ): Promise<AgentChain> {
    const newChain = this.chainRepo.create({
      organizationId,
      ...chain,
      createdByUserId: userId,
      isActive: true,
    });
    return this.chainRepo.save(newChain);
  }

  async recordLearningEvent(
    organizationId: string,
    event: Partial<AgentLearningEvent>
  ): Promise<AgentLearningEvent> {
    const learningEvent = this.learningRepo.create({
      organizationId,
      ...event,
    });
    return this.learningRepo.save(learningEvent);
  }

  // ============================================================
  // Scheduled Jobs
  // ============================================================

  @Cron(CronExpression.EVERY_HOUR)
  async hourlyCorrelationAnalysis(): Promise<void> {
    const orgs = await this.orgRepo.find({ where: { status: 'active' } });
    for (const org of orgs) {
      try {
        await this.runBatchCorrelationAnalysis(org.id, 24);
      } catch (error) {
        this.logger.error(`Hourly correlation analysis failed for ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async dailyInsightGeneration(): Promise<void> {
    const orgs = await this.orgRepo.find({ where: { status: 'active' } });
    for (const org of orgs) {
      try {
        await this.generateInsights(org.id);
      } catch (error) {
        this.logger.error(`Daily insight generation failed for ${org.id}: ${error.message}`);
      }
    }
  }

  @Cron(CronExpression.EVERY_WEEK)
  async weeklyKnowledgeGraphRebuild(): Promise<void> {
    try {
      await this.rebuildKnowledgeGraph();
    } catch (error) {
      this.logger.error(`Weekly knowledge graph rebuild failed: ${error.message}`);
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async predictiveModelMonitoring(): Promise<void> {
    const models = await this.modelRepo.find({
      where: { status: PredictiveModelStatus.DEPLOYED, isAutoRetrain: true },
    });

    for (const model of models) {
      if (model.nextRetrainAt && model.nextRetrainAt < new Date()) {
        try {
          await this.trainModel(model.id, model.trainedByUserId || '', model.organizationId);
        } catch (error) {
          this.logger.error(`Auto-retrain failed for model ${model.id}: ${error.message}`);
        }
      }
    }
  }

  // ============================================================
  // Helper Methods
  // ============================================================

  private initializeDefaultCorrelationRules(): void {
    const rules: CorrelationRule[] = [
      {
        id: 'procurement_inventory',
        name: 'Procurement-Inventory Correlation',
        sourceModules: [SignalSourceModule.PROCUREMENT],
        targetModules: [SignalSourceModule.INVENTORY],
        signalTypes: [SignalType.PURCHASE_ORDER_CREATED, SignalType.RECEIPT_RECEIVED, SignalType.STOCK_LOW],
        timeWindowMinutes: 1440,
        minCorrelation: 0.5,
        correlationType: CorrelationType.SUPPLY_CHAIN,
        enabled: true,
      },
      {
        id: 'finance_procurement',
        name: 'Finance-Procurement Correlation',
        sourceModules: [SignalSourceModule.FINANCE],
        targetModules: [SignalSourceModule.PROCUREMENT],
        signalTypes: [SignalType.INVOICE_RECEIVED, SignalType.PAYMENT_MADE, SignalType.PURCHASE_ORDER_APPROVED],
        timeWindowMinutes: 10080, // 1 week
        minCorrelation: 0.4,
        correlationType: CorrelationType.FINANCIAL,
        enabled: true,
      },
      {
        id: 'quality_supplier',
        name: 'Quality-Supplier Risk Correlation',
        sourceModules: [SignalSourceModule.QUALITY],
        targetModules: [SignalSourceModule.SUPPLIER, SignalSourceModule.RISK],
        signalTypes: [SignalType.NCR_OPENED, SignalType.INSPECTION_FAILED, SignalType.SUPPLIER_RISK_SCORE_INCREASED],
        timeWindowMinutes: 10080,
        minCorrelation: 0.6,
        correlationType: CorrelationType.RISK_PROPAGATION,
        enabled: true,
      },
      {
        id: 'logistics_inventory',
        name: 'Logistics-Inventory Correlation',
        sourceModules: [SignalSourceModule.LOGISTICS],
        targetModules: [SignalSourceModule.INVENTORY, SignalSourceModule.WAREHOUSE],
        signalTypes: [SignalType.SHIPMENT_DELAYED, SignalType.STOCK_LOW, SignalType.RECEIPT_RECEIVED],
        timeWindowMinutes: 2880, // 2 days
        minCorrelation: 0.5,
        correlationType: CorrelationType.SUPPLY_CHAIN,
        enabled: true,
      },
      {
        id: 'production_inventory',
        name: 'Production-Inventory Correlation',
        sourceModules: [SignalSourceModule.PRODUCTION],
        targetModules: [SignalSourceModule.INVENTORY, SignalSourceModule.SUPPLY_CHAIN],
        signalTypes: [SignalType.PRODUCTION_DELAY, SignalType.WORK_ORDER_DELAYED, SignalType.STOCK_LOW],
        timeWindowMinutes: 1440,
        minCorrelation: 0.5,
        correlationType: CorrelationType.DEPENDENCY,
        enabled: true,
      },
    ];

    for (const rule of rules) {
      this.correlationRules.set(`${rule.sourceModules[0]}_${rule.targetModules[0]}`, rule);
    }
  }

  private async loadCorrelationRules(): Promise<void> {
    // In production, load from database or config
    this.logger.log(`Loaded ${this.correlationRules.size} correlation rules`);
  }

  private calculateInitialConfidence(input: SignalInput): number {
    let confidence = 0.5;
    if (input.isAutomated) confidence += 0.2;
    if (input.severity === SignalSeverity.CRITICAL) confidence += 0.2;
    else if (input.severity === SignalSeverity.HIGH) confidence += 0.1;
    if (input.payload?.verified) confidence += 0.1;
    return Math.min(1, confidence);
  }

  private addToBuffer(organizationId: string, signal: CrossModuleSignal): void {
    if (!this.signalBuffer.has(organizationId)) {
      this.signalBuffer.set(organizationId, []);
    }
    const buffer = this.signalBuffer.get(organizationId)!;
    buffer.push(signal);

    // Trim old signals
    const cutoff = Date.now() - this.BUFFER_TTL_MS;
    const filtered = buffer.filter(s => s.createdAt.getTime() > cutoff);
    this.signalBuffer.set(organizationId, filtered);
  }

  // Mock data getters for knowledge graph building
  private async getSuppliersForGraph(organizationId: string): Promise<Array<{ id: string; name: string; riskScore: number; spend: number }>> {
    // In production, query actual supplier data
    return [];
  }

  private async getProductsForGraph(organizationId: string): Promise<Array<{ id: string; name: string; category: string; revenue: number }>> {
    return [];
  }

  private async getPOsForGraph(organizationId: string): Promise<Array<{ id: string; orderNumber: string; amount: number; status: string; supplierId: string }>> {
    return [];
  }

  // ============================================================
  // Dashboard & Analytics
  // ============================================================

  async getDashboardStats(organizationId: string): Promise<{
    totalSignals: number;
    activeSignals: number;
    criticalSignals: number;
    totalCorrelations: number;
    validatedCorrelations: number;
    totalInsights: number;
    actionableInsights: number;
    knowledgeGraphNodes: number;
    knowledgeGraphEdges: number;
    deployedModels: number;
    activeAgents: number;
    recentActivity: Array<{ type: string; count: number; period: string }>;
  }> {
    const [
      totalSignals,
      activeSignals,
      criticalSignals,
      totalCorrelations,
      validatedCorrelations,
      totalInsights,
      actionableInsights,
      kgNodes,
      kgEdges,
      deployedModels,
      activeAgents,
    ] = await Promise.all([
      this.signalRepo.count({ where: { organizationId } }),
      this.signalRepo.count({ where: { organizationId, status: SignalStatus.ACTIVE } }),
      this.signalRepo.count({ where: { organizationId, severity: SignalSeverity.CRITICAL, status: SignalStatus.ACTIVE } }),
      this.correlationRepo.count({ where: { organizationId } }),
      this.correlationRepo.count({ where: { organizationId, status: CorrelationStatus.VALIDATED } }),
      this.insightRepo.count({ where: { organizationId } }),
      this.insightRepo.count({ where: { organizationId, status: In([InsightStatus.GENERATED, InsightStatus.REVIEWED, InsightStatus.APPROVED] as InsightStatus[]) } }),
      this.kgNodeRepo.count({ where: { organizationId, status: GraphNodeStatus.ACTIVE } }),
      this.kgEdgeRepo.count({ where: { organizationId, isActive: true } }),
      this.modelRepo.count({ where: { organizationId, status: PredictiveModelStatus.DEPLOYED } }),
      this.agentRepo.count({ where: { organizationId, status: AgentStatus.ACTIVE } }),
    ]);

    return {
      totalSignals,
      activeSignals,
      criticalSignals,
      totalCorrelations,
      validatedCorrelations,
      totalInsights,
      actionableInsights,
      knowledgeGraphNodes: kgNodes,
      knowledgeGraphEdges: kgEdges,
      deployedModels,
      activeAgents,
      recentActivity: [
        { type: 'signals', count: totalSignals, period: 'all_time' },
        { type: 'correlations', count: totalCorrelations, period: 'all_time' },
        { type: 'insights', count: totalInsights, period: 'all_time' },
      ],
    };
  }

  async getSignalTrends(organizationId: string, days: number = 30): Promise<Array<{ date: string; count: number; bySeverity: Record<string, number> }>> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const signals = await this.signalRepo.find({
      where: { organizationId, createdAt: MoreThan(since) },
      order: { createdAt: 'ASC' },
    });

    const dailyMap = new Map<string, { total: number; bySeverity: Record<string, number> }>();
    for (const signal of signals) {
      const date = signal.createdAt.toISOString().split('T')[0];
      if (!dailyMap.has(date)) dailyMap.set(date, { total: 0, bySeverity: {} });
      const day = dailyMap.get(date)!;
      day.total++;
      day.bySeverity[signal.severity] = (day.bySeverity[signal.severity] || 0) + 1;
    }

    return Array.from(dailyMap.entries()).map(([date, data]) => ({ date, count: data.total, bySeverity: data.bySeverity }));
  }

  async getCorrelationNetwork(organizationId: string, minConfidence: number = 0.7): Promise<{
    nodes: Array<{ id: string; label: string; module: string; signalCount: number }>;
    edges: Array<{ source: string; target: string; weight: number; type: string }>;
  }> {
    const correlations = await this.correlationRepo.find({
      where: { organizationId, confidenceScore: MoreThan(minConfidence), status: CorrelationStatus.VALIDATED },
    });

    const moduleSignalCounts = new Map<string, number>();
    const moduleNodes = new Map<string, { id: string; label: string; module: string }>();

    for (const corr of correlations) {
      const sourceSignal = await this.signalRepo.findOne({ where: { id: corr.sourceSignalId } });
      const targetSignal = await this.signalRepo.findOne({ where: { id: corr.targetSignalId } });
      if (!sourceSignal || !targetSignal) continue;

      for (const signal of [sourceSignal, targetSignal]) {
        const key = signal.sourceModule;
        moduleSignalCounts.set(key, (moduleSignalCounts.get(key) || 0) + 1);
        if (!moduleNodes.has(key)) {
          moduleNodes.set(key, {
            id: `module_${key}`,
            label: key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
            module: key,
          });
        }
      }
    }

    const nodes = Array.from(moduleNodes.values()).map(n => ({
      ...n,
      signalCount: moduleSignalCounts.get(n.module) || 0,
    }));

    const edges = correlations.map(corr => {
      const sourceSignal = corr.sourceSignal;
      const targetSignal = corr.targetSignal;
      return {
        source: `module_${sourceSignal?.sourceModule || 'unknown'}`,
        target: `module_${targetSignal?.sourceModule || 'unknown'}`,
        weight: corr.confidenceScore,
        type: corr.correlationType,
      };
    });

    return { nodes, edges };
  }
}
