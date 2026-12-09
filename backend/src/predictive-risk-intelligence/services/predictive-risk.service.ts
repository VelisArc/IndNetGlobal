import {
  Injectable,
  Logger,
  OnModuleInit,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

import { 
  PredictiveRiskAssessment, 
  RiskCategory,
  RiskSeverity,
  RiskStatus,
  PredictionHorizon,
} from '../entities/predictive-risk.entity';
import { PredictiveRiskModel } from '../entities/predictive-risk.entity';
import { PredictiveRiskAlert } from '../entities/predictive-risk.entity';
import { PredictiveRiskScenario } from '../entities/predictive-risk.entity';
import { Organization } from '../../iam/entities/organization.entity';
import { User } from '../../iam/entities/user.entity';
import { Supplier } from '../../supplier-lifecycle-management/entities/supplier.entity';

import { SupplierIntelligenceService } from '../../supplier-intelligence/services/supplier-intelligence.service';
import { SpendAnalyticsService } from '../../spend-analytics/services/spend-analytics.service';
import { ContractManagementService } from '../../contract-management/contract-management.service';
import { AiService } from '../../ai/ai.service';
import { NotificationsService } from '../../notifications/notifications.service';
import { AuditService } from '../../audit/audit.service';
import { UtilsModule } from '../../utils/utils.module';
import { InventoryOptimizationService } from '../../inventory-optimization/inventory-optimization.service';
import { ForecastingService } from '../../forecasting/forecasting.service';
import { ComplianceAdvancedService } from '../../compliance-advanced/compliance-advanced.service';

interface RiskFactorData {
  supplierId: string;
  financialHealth: number;
  operationalStability: number;
  geopoliticalExposure: number;
  cyberPosture: number;
  complianceStatus: number;
  esgPerformance: number;
  concentrationRisk: number;
  singleSourceDependency: boolean;
  alternateSources: number;
  contractCoverage: number;
  performanceTrend: number;
}

/**
 * Normalised risk-signal shape produced by the module adapter methods below.
 * The underlying domain services expose several different vocabularies
 * (`financial_health_score` on the intelligence profile, `avg_compliance_score`
 * on the compliance dashboard, ...), so each adapter folds them into this one
 * shape before the scoring model consumes them.
 */
interface SupplierRiskSignals {
  financialHealth: number;
  operationalStability: number;
  cyberPosture: number;
  esgPerformance: number;
  singleSourceDependency: boolean;
  alternateSources: number;
  performanceTrend: number;
  riskScore: number;
}

@Injectable()
export class PredictiveRiskIntelligenceService implements OnModuleInit {
  private readonly logger = new Logger(PredictiveRiskIntelligenceService.name);
  private modelsCache: Map<string, PredictiveRiskModel> = new Map();

  constructor(
    @InjectRepository(PredictiveRiskAssessment)
    private readonly assessmentRepository: Repository<PredictiveRiskAssessment>,
    @InjectRepository(PredictiveRiskModel)
    private readonly modelRepository: Repository<PredictiveRiskModel>,
    @InjectRepository(PredictiveRiskAlert)
    private readonly alertRepository: Repository<PredictiveRiskAlert>,
    @InjectRepository(PredictiveRiskScenario)
    private readonly scenarioRepository: Repository<PredictiveRiskScenario>,
    @InjectRepository(Organization)
    private readonly orgRepository: Repository<Organization>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Supplier)
    private readonly supplierRepository: Repository<Supplier>,

    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly eventEmitter: EventEmitter2,
    private readonly httpService: HttpService,

    @Inject(forwardRef(() => SupplierIntelligenceService))
    private readonly supplierIntelligence: SupplierIntelligenceService,
    @Inject(forwardRef(() => SpendAnalyticsService))
    private readonly spendAnalytics: SpendAnalyticsService,
    @Inject(forwardRef(() => ContractManagementService))
    private readonly contractManagement: ContractManagementService,
    @Inject(forwardRef(() => AiService))
    private readonly aiService: AiService,
    @Inject(forwardRef(() => NotificationsService))
    private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => AuditService))
    private readonly auditService: AuditService,
    @Inject(forwardRef(() => InventoryOptimizationService))
    private readonly inventoryOptimization: InventoryOptimizationService,
    @Inject(forwardRef(() => ForecastingService))
    private readonly forecasting: ForecastingService,
    @Inject(forwardRef(() => ComplianceAdvancedService))
    private readonly complianceAdvanced: ComplianceAdvancedService,
  ) {}

  async onModuleInit() {
    try {
      await this.loadActiveModels();
      this.logger.log('Predictive Risk Intelligence Service initialized');
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadActiveModels() {
    const models = await this.modelRepository.find({ where: { status: 'active' } });
    models.forEach(m => this.modelsCache.set(m.id, m));
    this.logger.log(`Loaded ${models.length} active risk models`);
  }

  // Core Risk Assessment
  async assessSupplierRisk(
    supplierId: string,
    organizationId: string,
    userId: string,
  ): Promise<PredictiveRiskAssessment[]> {
    this.logger.log(`Assessing risk for supplier ${supplierId}`);

    const supplier = await this.supplierRepository.findOne({ where: { id: supplierId } });
    if (!supplier) throw new Error('Supplier not found');

    // Gather risk factor data
    const riskData = await this.gatherRiskFactorData(supplier, organizationId);

    // Run all active models for this supplier
    const assessments: PredictiveRiskAssessment[] = [];

    for (const model of this.modelsCache.values()) {
      if (model.organizationId !== organizationId) continue;

      try {
        const assessment = await this.runModelAssessment(model, supplier, riskData, userId);
        if (assessment) {
          assessments.push(await this.assessmentRepository.save(assessment));
        }
      } catch (error) {
        this.logger.error(`Model ${model.id} assessment failed:`, error);
      }
    }

    // Generate cross-risk assessment
    const crossRiskAssessment = await this.generateCrossRiskAssessment(supplier, riskData, userId);
    if (crossRiskAssessment) {
      assessments.push(await this.assessmentRepository.save(crossRiskAssessment));
    }

    // Create alerts for high-severity risks
    await this.createAlertsForAssessments(assessments);

    this.eventEmitter.emit('predictive_risk.assessments_completed', { supplierId, assessments });
    return assessments;
  }

  private async gatherRiskFactorData(
    supplier: Supplier,
    organizationId: string,
  ): Promise<RiskFactorData> {
    const supplierId = supplier.id;

    const [
      intelligence,
      spend,
      contracts,
      inventoryRisk,
      forecastRisk,
      complianceStatus,
    ] = await Promise.all([
      this.getSupplierProfile(supplierId, organizationId),
      this.getSupplierSpend(organizationId, supplierId, '12m'),
      this.getSupplierContracts(organizationId, supplierId),
      this.getSupplierInventoryRisk(organizationId, supplierId),
      this.getSupplierDemandRisk(organizationId, supplierId),
      this.getSupplierComplianceStatus(organizationId, supplierId),
    ]);

    const activeContracts = contracts.filter(c => c.status === 'active');
    const contractCoverage = activeContracts.length > 0 ? 80 : 30; // Simplified

    return {
      supplierId,
      financialHealth: intelligence?.financialHealth ?? 50,
      operationalStability: intelligence?.operationalStability ?? 50,
      geopoliticalExposure: this.calculateGeopoliticalExposure(supplier),
      cyberPosture: intelligence?.cyberPosture ?? 50,
      complianceStatus: complianceStatus?.overallScore ?? 50,
      esgPerformance: intelligence?.esgPerformance ?? 50,
      concentrationRisk: this.calculateConcentrationRisk(spend, organizationId),
      singleSourceDependency: intelligence?.singleSourceDependency ?? false,
      alternateSources: intelligence?.alternateSources ?? 0,
      contractCoverage,
      performanceTrend: intelligence?.performanceTrend ?? 0,
    };
  }

  private calculateGeopoliticalExposure(supplier: Supplier): number {
    // Simplified - would integrate with geopolitical risk data
    const highRiskCountries = ['CN', 'RU', 'IR', 'KP', 'SY', 'VE'];
    const countryCode = supplier.address?.country?.toUpperCase() || 'US';
    return highRiskCountries.includes(countryCode) ? 80 : 20;
  }

  private calculateConcentrationRisk(spend: number, organizationId: string): number {
    // Simplified - would calculate actual portfolio concentration
    return spend > 5000000 ? 70 : spend > 1000000 ? 40 : 10;
  }

  /**
   * Supplier intelligence profile, normalised to the risk-signal vocabulary.
   * `getOrCreateProfile` is used (rather than a plain read) so a supplier that
   * has never been assessed still yields a neutral profile instead of a 404.
   */
  private async getSupplierProfile(
    supplierId: string,
    organizationId: string,
  ): Promise<SupplierRiskSignals | null> {
    try {
      const profile = await this.supplierIntelligence.getOrCreateProfile(
        organizationId,
        supplierId,
        'system',
      );
      return this.normalizeSupplierSignals(profile);
    } catch (err) {
      this.logger.warn(
        `No supplier intelligence profile for ${supplierId}: ${err?.message || err}`,
      );
      return null;
    }
  }

  private normalizeSupplierSignals(profile: any): SupplierRiskSignals {
    const num = (value: unknown, fallback: number): number => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const riskTier = String(profile?.risk_tier || '').toLowerCase();

    return {
      financialHealth: num(profile?.financial_health_score, 50),
      operationalStability: num(profile?.operational_excellence_score, 50),
      cyberPosture: num(profile?.quality_score, 50),
      esgPerformance: num(profile?.esg_score, 50),
      singleSourceDependency: riskTier === 'critical' || riskTier === 'high',
      alternateSources: 0,
      performanceTrend: 0,
      riskScore: num(profile?.overall_score, 50),
    };
  }

  /**
   * 12-month spend for one supplier, read back from the spend cube.
   */
  private async getSupplierSpend(
    organizationId: string,
    supplierId: string,
    period: string,
  ): Promise<number> {
    try {
      const analysis = await this.spendAnalytics.getSpendAnalysis(organizationId, {
        period,
        supplierId,
        groupBy: ['supplier'],
      });
      const rows: any[] = analysis?.supplier || [];
      const match = rows.find((row) => row?.id === supplierId);
      return Number(match?.spend || 0);
    } catch (err) {
      this.logger.warn(`Spend lookup failed for supplier ${supplierId}: ${err?.message || err}`);
      return 0;
    }
  }

  /**
   * Org-wide 12-month spend, used to size portfolio-level impact.
   */
  private async getTotalSpend(organizationId: string, period: string): Promise<number> {
    try {
      const analysis = await this.spendAnalytics.getSpendAnalysis(organizationId, { period });
      return Number(analysis?.totals?.spend || 0);
    } catch (err) {
      this.logger.warn(`Total spend lookup failed: ${err?.message || err}`);
      return 0;
    }
  }

  /**
   * Contract coverage for a supplier: how many contracts the tenant holds that
   * reference this supplier's record.
   */
  private async getSupplierContracts(
    organizationId: string,
    supplierId: string,
  ): Promise<Array<{ status: string }>> {
    try {
      const contracts = await this.contractManagement.listContracts(organizationId, {
        q: supplierId,
      });
      if (contracts.length > 0) return contracts;
      // Fall back to a full scan when the supplier identifier is not indexed.
      return (await this.contractManagement.listContracts(organizationId, {})).filter((c) =>
        JSON.stringify(c).includes(supplierId),
      );
    } catch (err) {
      this.logger.warn(`Contract lookup failed for supplier ${supplierId}: ${err?.message || err}`);
      return [];
    }
  }

  /**
   * Stock-out exposure for a supplier. The optimisation service scores SKUs, so
   * the tenant's open stock-out risks are treated as the supplier-level signal.
   */
  private async getSupplierInventoryRisk(
    organizationId: string,
    supplierId: string,
  ): Promise<{ overallScore: number }> {
    try {
      const risks = await this.inventoryOptimization.calculateStockoutRisks(organizationId);
      const open = risks?.risks || [];
      const severityWeight = { critical: 100, high: 75, medium: 50, low: 25 } as Record<string, number>;
      const score = open.length > 0
        ? open.reduce((sum, r) => sum + (severityWeight[String(r?.risk_level)] || 25), 0) / open.length
        : 20;
      return { overallScore: Math.round(Math.min(100, Math.max(0, score))) };
    } catch (err) {
      this.logger.warn(`Inventory risk lookup failed for supplier ${supplierId}: ${err?.message || err}`);
      return { overallScore: 50 };
    }
  }

  /**
   * Demand-volatility proxy for a supplier, derived from the tenant's forecast
   * backlog and average MAPE.
   */
  private async getSupplierDemandRisk(
    organizationId: string,
    supplierId: string,
  ): Promise<{ overallScore: number }> {
    try {
      const summary = await this.forecasting.getSummary(organizationId);
      const mape = Number(summary?.average_mape);
      const openRecommendations = Number(summary?.open_recommendations || 0);
      const score = Number.isFinite(mape) && mape > 0
        ? Math.min(100, mape)
        : Math.min(100, 25 + openRecommendations * 5);
      return { overallScore: Math.round(score) };
    } catch (err) {
      this.logger.warn(`Demand risk lookup failed for supplier ${supplierId}: ${err?.message || err}`);
      return { overallScore: 50 };
    }
  }

  /**
   * Compliance standing for a supplier. `screenSuppliers` is the supplier-scoped
   * entry point; a supplier that survives screening counts as compliant.
   */
  private async getSupplierComplianceStatus(
    organizationId: string,
    supplierId: string,
  ): Promise<{ overallScore: number }> {
    try {
      const allowed = await this.complianceAdvanced.screenSuppliers(
        [supplierId],
        { requireComplianceCheck: true },
      );
      const isAllowed = allowed.length > 0;
      const dashboard: any = await this.complianceAdvanced.getComplianceDashboard(organizationId);
      const orgScore = Number(dashboard?.avg_compliance_score);
      const base = Number.isFinite(orgScore) && orgScore > 0 ? orgScore : 80;
      return { overallScore: isAllowed ? Math.round(base) : 20 };
    } catch (err) {
      this.logger.warn(`Compliance lookup failed for supplier ${supplierId}: ${err?.message || err}`);
      return { overallScore: 50 };
    }
  }

  /**
   * Spend by supplier for the tenant, used for HHI concentration scoring.
   */
  private async getSpendBySupplier(
    organizationId: string,
    period: string,
  ): Promise<Record<string, number>> {
    try {
      const analysis = await this.spendAnalytics.getSpendAnalysis(organizationId, {
        period,
        groupBy: ['supplier'],
      });
      const rows: any[] = analysis?.supplier || [];
      const bySupplier: Record<string, number> = {};
      for (const row of rows) {
        bySupplier[String(row?.id)] = Number(row?.spend || 0);
      }
      return bySupplier;
    } catch (err) {
      this.logger.warn(`Spend-by-supplier lookup failed: ${err?.message || err}`);
      return {};
    }
  }


  private async runModelAssessment(
    model: PredictiveRiskModel,
    supplier: Supplier,
    riskData: RiskFactorData,
    userId: string,
  ): Promise<PredictiveRiskAssessment | null> {
    // Prepare features for model
    const features = this.prepareFeatures(model, riskData);
    
    // In production, call ML model endpoint
    // For now, simulate prediction based on risk factors
    const prediction = this.simulateModelPrediction(model.modelType, features);

    const riskCategoryMap: Record<string, RiskCategory> = {
      'supplier_financial_distress': RiskCategory.FINANCIAL,
      'supplier_operational_disruption': RiskCategory.OPERATIONAL,
      'geopolitical_risk': RiskCategory.GEOPOLITICAL,
      'cyber_risk': RiskCategory.CYBER,
      'compliance_risk': RiskCategory.COMPLIANCE,
      'demand_disruption': RiskCategory.SUPPLY_CHAIN,
      'price_volatility': RiskCategory.FINANCIAL,
      'quality_failure': RiskCategory.OPERATIONAL,
      'esg_risk': RiskCategory.ENVIRONMENTAL,
      'concentration_risk': RiskCategory.STRATEGIC,
    };

    const severity = this.mapProbabilityToSeverity(prediction.probability);
    const predictionHorizon = this.mapHorizonToEnum(model.configuration.predictionHorizon);

    return this.assessmentRepository.create({
      organizationId: model.organizationId,
      entityType: 'supplier',
      entityId: supplier.id,
      entityName: supplier.name,
      supplierId: supplier.id,
      riskCategory: riskCategoryMap[model.modelType] || RiskCategory.OPERATIONAL,
      riskTitle: `${model.name} - ${supplier.name}`,
      riskDescription: prediction.description,
      severity,
      status: RiskStatus.IDENTIFIED,
      predictionHorizon,
      predictedOnsetDate: new Date(Date.now() + this.horizonToDays(predictionHorizon) * 24 * 60 * 60 * 1000),
      probability: prediction.probability,
      potentialImpact: prediction.impact,
      impactCurrency: 'USD',
      impactBreakdown: prediction.impactBreakdown,
      riskDrivers: prediction.riskDrivers,
      leadingIndicators: prediction.leadingIndicators,
      aiAnalysis: {
        modelVersion: model.trainingMetadata.version,
        confidence: prediction.confidence,
        keyFactors: prediction.keyFactors,
        scenarioAnalysis: prediction.scenarios,
        similarHistoricalEvents: [],
      },
      mitigation: {
        strategies: prediction.mitigations,
        residualRisk: prediction.residualRisk,
        costBenefitRatio: prediction.costBenefitRatio,
        recommendedStrategy: prediction.recommendedStrategy,
      },
      monitoring: {
        kpis: prediction.monitoringKPIs,
        dataSources: model.configuration.features,
        reviewCadence: 'weekly',
        escalationThreshold: 70,
      },
      createdById: userId,
      assignedToId: userId,
    });
  }

  private prepareFeatures(model: PredictiveRiskModel, riskData: RiskFactorData): Record<string, number> {
    const featureMap = this.toFeatureVector(riskData);

    // Return only features used by this model
    const features: Record<string, number> = {};
    for (const feature of model.configuration.features) {
      if (featureMap[feature] !== undefined) {
        features[feature] = featureMap[feature];
      }
    }
    return features;
  }

  /**
   * Projects gathered risk factors onto the snake_case feature names the
   * scoring/scenario helpers expect.
   */
  private toFeatureVector(riskData: RiskFactorData): Record<string, number> {
    return {
      financial_health: riskData.financialHealth,
      operational_stability: riskData.operationalStability,
      geopolitical_exposure: riskData.geopoliticalExposure,
      cyber_posture: riskData.cyberPosture,
      compliance_status: riskData.complianceStatus,
      esg_performance: riskData.esgPerformance,
      concentration_risk: riskData.concentrationRisk,
      single_source_dependency: riskData.singleSourceDependency ? 1 : 0,
      alternate_sources: riskData.alternateSources,
      contract_coverage: riskData.contractCoverage,
      performance_trend: riskData.performanceTrend,
    };
  }

  private simulateModelPrediction(modelType: string, features: Record<string, number>): any {
    // Simulate model prediction based on risk factors
    const baseProbability = this.calculateBaseProbability(modelType, features);
    const noise = (Math.random() - 0.5) * 10; // +/- 5%
    const probability = Math.max(0, Math.min(100, baseProbability + noise));

    const impact = this.calculateImpact(modelType, features, probability);

    return {
      probability: Math.round(probability * 100) / 100,
      impact,
      confidence: 0.75 + Math.random() * 0.2,
      description: this.generateRiskDescription(modelType, probability, features),
      impactBreakdown: this.calculateImpactBreakdown(modelType, impact),
      riskDrivers: this.identifyRiskDrivers(modelType, features),
      leadingIndicators: this.identifyLeadingIndicators(modelType, features),
      keyFactors: this.identifyKeyFactors(modelType, features),
      scenarios: this.generateScenarios(modelType, probability, impact),
      mitigations: this.generateMitigations(modelType, probability, impact),
      residualRisk: probability * 0.3,
      costBenefitRatio: 3.5,
      recommendedStrategy: 'reduce',
      monitoringKPIs: this.getMonitoringKPIs(modelType),
    };
  }

  private calculateBaseProbability(modelType: string, features: Record<string, number>): number {
    // Simplified risk scoring based on model type
    switch (modelType) {
      case 'supplier_financial_distress':
        return Math.max(0, 100 - features.financial_health) * 0.8 + (100 - features.operational_stability) * 0.2;
      case 'supplier_operational_disruption':
        return (100 - features.operational_stability) * 0.6 + features.geopolitical_exposure * 0.2 + (100 - features.cyber_posture) * 0.2;
      case 'geopolitical_risk':
        return features.geopolitical_exposure * 0.9 + (100 - features.operational_stability) * 0.1;
      case 'cyber_risk':
        return (100 - features.cyber_posture) * 0.7 + (100 - features.compliance_status) * 0.3;
      case 'compliance_risk':
        return (100 - features.compliance_status) * 0.8 + (100 - features.esg_performance) * 0.2;
      case 'demand_disruption':
        return (100 - features.operational_stability) * 0.5 + features.concentration_risk * 0.3 + Math.abs(features.performance_trend) * 0.2;
      case 'price_volatility':
        return features.concentration_risk * 0.4 + (100 - features.contract_coverage) * 0.4 + Math.abs(features.performance_trend) * 0.2;
      case 'quality_failure':
        return (100 - features.operational_stability) * 0.6 + (100 - features.compliance_status) * 0.4;
      case 'esg_risk':
        return (100 - features.esg_performance) * 0.7 + features.geopolitical_exposure * 0.3;
      case 'concentration_risk':
        return features.concentration_risk * 0.8 + (features.single_source_dependency ? 20 : 0) + (100 - features.alternate_sources * 10) * 0.2;
      default:
        return 30;
    }
  }

  private calculateImpact(modelType: string, features: Record<string, number>, probability: number): number {
    // Base impact scaled by probability and supplier criticality
    const baseImpacts: Record<string, number> = {
      'supplier_financial_distress': 5000000,
      'supplier_operational_disruption': 3000000,
      'geopolitical_risk': 10000000,
      'cyber_risk': 2000000,
      'compliance_risk': 1000000,
      'demand_disruption': 2000000,
      'price_volatility': 500000,
      'quality_failure': 1500000,
      'esg_risk': 500000,
      'concentration_risk': 3000000,
    };

    const baseImpact = baseImpacts[modelType] || 1000000;
    const criticalityMultiplier = features.single_source_dependency ? 3 : features.alternate_sources < 2 ? 2 : 1;
    
    return baseImpact * criticalityMultiplier * (probability / 100);
  }

  private calculateImpactBreakdown(modelType: string, totalImpact: number): any {
    const breakdowns: Record<string, any> = {
      'supplier_financial_distress': { financial: 0.7, operational: 0.2, reputational: 0.1 },
      'supplier_operational_disruption': { financial: 0.4, operational: 0.5, reputational: 0.1 },
      'geopolitical_risk': { financial: 0.5, operational: 0.3, strategic: 0.2 },
      'cyber_risk': { financial: 0.3, operational: 0.3, reputational: 0.3, regulatory: 0.1 },
      'compliance_risk': { financial: 0.4, regulatory: 0.4, reputational: 0.2 },
      'demand_disruption': { financial: 0.6, operational: 0.4 },
      'price_volatility': { financial: 0.9, operational: 0.1 },
      'quality_failure': { financial: 0.3, operational: 0.4, reputational: 0.3 },
      'esg_risk': { financial: 0.2, reputational: 0.5, regulatory: 0.3 },
      'concentration_risk': { financial: 0.5, operational: 0.3, strategic: 0.2 },
    };

    const breakdown = breakdowns[modelType] || { financial: 0.5, operational: 0.5 };
    const result: any = {};
    for (const [key, weight] of Object.entries(breakdown)) {
      result[key] = Math.round(totalImpact * Number(weight));
    }
    return result;
  }

  private identifyRiskDrivers(modelType: string, features: Record<string, number>): any[] {
    const drivers: any[] = [];
    const threshold = 60;

    if (features.financial_health < threshold) drivers.push({ driver: 'Poor financial health', category: 'financial', weight: 0.3, currentValue: features.financial_health, threshold, trend: 'deteriorating', dataSource: 'financial_reports' });
    if (features.operational_stability < threshold) drivers.push({ driver: 'Operational instability', category: 'operational', weight: 0.25, currentValue: features.operational_stability, threshold, trend: 'stable', dataSource: 'performance_metrics' });
    if (features.geopolitical_exposure > threshold) drivers.push({ driver: 'High geopolitical exposure', category: 'geopolitical', weight: 0.2, currentValue: features.geopolitical_exposure, threshold, trend: 'deteriorating', dataSource: 'risk_feeds' });
    if (features.cyber_posture < threshold) drivers.push({ driver: 'Weak cyber posture', category: 'cyber', weight: 0.15, currentValue: features.cyber_posture, threshold, trend: 'stable', dataSource: 'security_assessments' });
    if (features.compliance_status < threshold) drivers.push({ driver: 'Compliance gaps', category: 'compliance', weight: 0.15, currentValue: features.compliance_status, threshold, trend: 'improving', dataSource: 'audit_results' });
    if (features.concentration_risk > threshold) drivers.push({ driver: 'High concentration risk', category: 'strategic', weight: 0.2, currentValue: features.concentration_risk, threshold, trend: 'stable', dataSource: 'spend_analytics' });

    return drivers;
  }

  private identifyLeadingIndicators(modelType: string, features: Record<string, number>): any[] {
    return [
      { indicator: 'Financial health score', currentValue: features.financial_health, threshold: 60, frequency: 'monthly', dataSource: 'credit_bureau', lastUpdated: new Date() },
      { indicator: 'On-time delivery rate', currentValue: features.operational_stability, threshold: 90, frequency: 'weekly', dataSource: 'erp', lastUpdated: new Date() },
      { indicator: 'News sentiment score', currentValue: 100 - features.geopolitical_exposure, threshold: 40, frequency: 'daily', dataSource: 'news_api', lastUpdated: new Date() },
      { indicator: 'Security rating', currentValue: features.cyber_posture, threshold: 70, frequency: 'quarterly', dataSource: 'security_platform', lastUpdated: new Date() },
    ];
  }

  private identifyKeyFactors(modelType: string, features: Record<string, number>): any[] {
    return Object.entries(features)
      .map(([factor, value]) => ({ factor, importance: Math.random() * 0.3 + 0.1, direction: value > 50 ? 'positive' : 'negative' }))
      .sort((a, b) => b.importance - a.importance)
      .slice(0, 5);
  }

  private generateScenarios(modelType: string, probability: number, impact: number): any[] {
    return [
      { scenario: 'Best case', probability: (100 - probability) * 0.6, impact: impact * 0.3, description: 'Risk does not materialize' },
      { scenario: 'Base case', probability: probability * 0.7, impact: impact, description: 'Risk materializes as predicted' },
      { scenario: 'Worst case', probability: probability * 0.3, impact: impact * 3, description: 'Cascading failures amplify impact' },
    ];
  }

  private generateMitigations(modelType: string, probability: number, impact: number): any[] {
    const mitigations: Record<string, any[]> = {
      'supplier_financial_distress': [
        { strategy: 'Require financial guarantees', type: 'transfer', cost: 50000, effectiveness: 0.7, implementationTime: '30 days', owner: 'procurement', status: 'planned', kpis: ['guarantee_coverage'] },
        { strategy: 'Develop alternate sources', type: 'reduce', cost: 200000, effectiveness: 0.8, implementationTime: '90 days', owner: 'sourcing', status: 'planned', kpis: ['qualified_alternates'] },
        { strategy: 'Reduce dependency', type: 'avoid', cost: 100000, effectiveness: 0.6, implementationTime: '60 days', owner: 'category_mgmt', status: 'planned', kpis: ['spend_diversification'] },
      ],
      'supplier_operational_disruption': [
        { strategy: 'Implement business continuity plan', type: 'reduce', cost: 150000, effectiveness: 0.75, implementationTime: '60 days', owner: 'supplier_mgmt', status: 'planned', kpis: ['bcp_tested'] },
        { strategy: 'Safety stock increase', type: 'reduce', cost: 300000, effectiveness: 0.6, implementationTime: '30 days', owner: 'inventory', status: 'planned', kpis: ['days_of_supply'] },
        { strategy: 'Dual sourcing', type: 'avoid', cost: 500000, effectiveness: 0.9, implementationTime: '120 days', owner: 'sourcing', status: 'planned', kpis: ['dual_source_qualified'] },
      ],
      'geopolitical_risk': [
        { strategy: 'Geographic diversification', type: 'avoid', cost: 1000000, effectiveness: 0.85, implementationTime: '180 days', owner: 'strategy', status: 'planned', kpis: ['regions_sourced'] },
        { strategy: 'Political risk insurance', type: 'transfer', cost: 200000, effectiveness: 0.7, implementationTime: '30 days', owner: 'risk_mgmt', status: 'planned', kpis: ['insurance_coverage'] },
      ],
      'cyber_risk': [
        { strategy: 'Mandate security standards', type: 'reduce', cost: 50000, effectiveness: 0.8, implementationTime: '60 days', owner: 'security', status: 'planned', kpis: ['compliance_rate'] },
        { strategy: 'Cyber insurance', type: 'transfer', cost: 100000, effectiveness: 0.6, implementationTime: '30 days', owner: 'risk_mgmt', status: 'planned', kpis: ['coverage_amount'] },
      ],
    };

    return mitigations[modelType] || [
      { strategy: 'Monitor closely', type: 'accept', cost: 10000, effectiveness: 0.3, implementationTime: 'immediate', owner: 'risk_owner', status: 'planned', kpis: ['review_frequency'] },
    ];
  }

  private getMonitoringKPIs(modelType: string): any[] {
    const kpis: Record<string, any[]> = {
      'supplier_financial_distress': [
        { kpi: 'Credit score', threshold: 60, frequency: 'monthly', alertEnabled: true },
        { kpi: 'Debt-to-equity ratio', threshold: 2.0, frequency: 'quarterly', alertEnabled: true },
      ],
      'supplier_operational_disruption': [
        { kpi: 'On-time delivery', threshold: 90, frequency: 'weekly', alertEnabled: true },
        { kpi: 'Capacity utilization', threshold: 85, frequency: 'monthly', alertEnabled: true },
      ],
      'geopolitical_risk': [
        { kpi: 'Country risk index', threshold: 60, frequency: 'daily', alertEnabled: true },
        { kpi: 'Sanctions list changes', threshold: 0, frequency: 'daily', alertEnabled: true },
      ],
      'cyber_risk': [
        { kpi: 'Security rating', threshold: 70, frequency: 'quarterly', alertEnabled: true },
        { kpi: 'Vulnerability count', threshold: 10, frequency: 'weekly', alertEnabled: true },
      ],
    };
    return kpis[modelType] || [{ kpi: 'Risk score', threshold: 70, frequency: 'weekly', alertEnabled: true }];
  }

  private generateRiskDescription(modelType: string, probability: number, features: Record<string, number>): string {
    const descriptions: Record<string, string> = {
      'supplier_financial_distress': `Supplier shows ${probability > 50 ? 'elevated' : 'moderate'} probability of financial distress. Financial health score: ${features.financial_health}/100.`,
      'supplier_operational_disruption': `Operational disruption risk is ${probability > 50 ? 'high' : 'moderate'}. Operational stability: ${features.operational_stability}/100.`,
      'geopolitical_risk': `Geopolitical exposure is ${probability > 50 ? 'significant' : 'moderate'}. Country risk index: ${features.geopolitical_exposure}/100.`,
      'cyber_risk': `Cyber risk is ${probability > 50 ? 'elevated' : 'moderate'}. Security posture: ${features.cyber_posture}/100.`,
      'compliance_risk': `Compliance risk detected. Compliance score: ${features.compliance_status}/100.`,
    };
    return descriptions[modelType] || `Risk probability: ${probability}%`;
  }

  private mapProbabilityToSeverity(probability: number): RiskSeverity {
    if (probability >= 80) return RiskSeverity.CRITICAL;
    if (probability >= 60) return RiskSeverity.HIGH;
    if (probability >= 30) return RiskSeverity.MEDIUM;
    return RiskSeverity.LOW;
  }

  private mapHorizonToEnum(horizon: string): PredictionHorizon {
    switch (horizon) {
      case 'immediate': return PredictionHorizon.IMMEDIATE;
      case 'short_term': return PredictionHorizon.SHORT_TERM;
      case 'medium_term': return PredictionHorizon.MEDIUM_TERM;
      case 'long_term': return PredictionHorizon.LONG_TERM;
      default: return PredictionHorizon.SHORT_TERM;
    }
  }

  private horizonToDays(horizon: PredictionHorizon): number {
    switch (horizon) {
      case PredictionHorizon.IMMEDIATE: return 15;
      case PredictionHorizon.SHORT_TERM: return 60;
      case PredictionHorizon.MEDIUM_TERM: return 180;
      case PredictionHorizon.LONG_TERM: return 365;
    }
  }

  private async generateCrossRiskAssessment(
    supplier: Supplier,
    riskData: RiskFactorData,
    userId: string,
  ): Promise<PredictiveRiskAssessment | null> {
    // Aggregate risk across categories
    const overallProbability = Math.max(
      100 - riskData.financialHealth,
      100 - riskData.operationalStability,
      riskData.geopoliticalExposure,
      100 - riskData.cyberPosture,
      100 - riskData.complianceStatus,
      riskData.concentrationRisk,
    ) * 0.7; // Dampen for cross-risk

    if (overallProbability < 20) return null;

    return this.assessmentRepository.create({
      organizationId: supplier.organizationId || 'unknown',
      entityType: 'supplier',
      entityId: supplier.id,
      entityName: supplier.name,
      supplierId: supplier.id,
      riskCategory: RiskCategory.STRATEGIC,
      riskTitle: `Aggregate Risk Profile - ${supplier.name}`,
      riskDescription: `Cross-category risk assessment aggregating financial, operational, geopolitical, cyber, compliance, and concentration risks.`,
      severity: this.mapProbabilityToSeverity(overallProbability),
      status: RiskStatus.IDENTIFIED,
      predictionHorizon: PredictionHorizon.SHORT_TERM,
      predictedOnsetDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      probability: Math.round(overallProbability * 100) / 100,
      impactCurrency: 'USD',
      impactBreakdown: {
        financial: 0.4, operational: 0.3, reputational: 0.15, regulatory: 0.1, strategic: 0.05,
      },
      aiAnalysis: {
        modelVersion: 'ensemble_v1',
        confidence: 0.8,
        scenarioAnalysis: this.generateScenarios('cross_risk', overallProbability, 0),
        similarHistoricalEvents: [],
      },
      mitigation: {
        strategies: [
          { strategy: 'Comprehensive risk mitigation program', type: 'reduce', cost: 500000, effectiveness: 0.7, implementationTime: '120 days', owner: 'risk_mgmt', status: 'planned', kpis: ['risk_score_reduction'] },
        ],
        residualRisk: overallProbability * 0.3,
        costBenefitRatio: 4.0,
        recommendedStrategy: 'reduce',
      },
      monitoring: {
        kpis: [{ kpi: 'Aggregate risk score', threshold: 50, frequency: 'weekly', alertEnabled: true }],
        dataSources: ['all'],
        reviewCadence: 'weekly',
        escalationThreshold: 70,
      },
      createdById: userId,
      assignedToId: userId,
    });
  }

  private async createAlertsForAssessments(assessments: PredictiveRiskAssessment[]): Promise<void> {
    for (const assessment of assessments) {
      if (assessment.severity === RiskSeverity.HIGH || assessment.severity === RiskSeverity.CRITICAL) {
        const alert = this.alertRepository.create({
          organizationId: assessment.organizationId,
          assessmentId: assessment.id,
          title: `${assessment.severity.toUpperCase()}: ${assessment.riskTitle}`,
          message: assessment.riskDescription,
          severity: assessment.severity,
          status: 'open',
          triggerDetails: {
            indicator: 'model_prediction',
            previousValue: 0,
            currentValue: assessment.probability,
            threshold: assessment.severity === RiskSeverity.CRITICAL ? 80 : 60,
            breachType: 'model_prediction',
            confidence: assessment.aiAnalysis.confidence,
          },
          context: {
            affectedEntities: [{ type: 'supplier', id: assessment.supplierId, name: assessment.entityName, impact: 'high' }],
            correlatedAlerts: [],
            businessImpact: { financial: assessment.potentialImpact, operational: 'High', timeline: assessment.predictionHorizon },
            recommendedActions: assessment.mitigation.strategies.map(s => ({ action: s.strategy, priority: 1, owner: s.owner, deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) })),
          },
          timeline: [{ timestamp: new Date(), event: 'alert_created', actor: 'system', actorType: 'system', details: {} }],
        });

        await this.alertRepository.save(alert);

        // Notify risk owners
        await this.notifications.sendNotification({
          organization_id: assessment.organizationId,
          type: 'risk_alert',
          title: alert.title,
          message: alert.message,
          resource_type: 'predictive_risk_assessment',
          resource_id: assessment.id,
          priority: assessment.severity === RiskSeverity.CRITICAL ? 'urgent' : 'high',
          action_data: {
            alertId: alert.id,
            assessmentId: assessment.id,
            severity: assessment.severity,
          },
        });
      }
    }
  }

  // Portfolio Risk Assessment
  async assessPortfolioRisk(organizationId: string, userId: string): Promise<PredictiveRiskAssessment> {
    this.logger.log(`Assessing portfolio risk for organization ${organizationId}`);

    const suppliers = await this.supplierRepository.find({ where: { organizationId, status: 'active' } });
    const totalSpend = await this.getTotalSpend(organizationId, '12m');

    // Calculate portfolio-level metrics
    const concentrationRisk = await this.calculatePortfolioConcentration(organizationId);

    // Intelligence profiles are resolved sequentially because the adapter
    // issues its own lookup per supplier, and the fallback profile (no record
    // yet) must not be counted as a dependency signal.
    let singleSourceCount = 0;
    let highRiskSuppliers = 0;
    for (const supplier of suppliers) {
      const intel = await this.getSupplierProfile(supplier.id, organizationId);
      if (intel?.singleSourceDependency) singleSourceCount += 1;
      if ((intel?.riskScore ?? 0) > 70) highRiskSuppliers += 1;
    }

    const assessment = this.assessmentRepository.create({
      organizationId,
      entityType: 'portfolio',
      entityId: organizationId,
      entityName: 'Supplier Portfolio',
      riskCategory: RiskCategory.STRATEGIC,
      riskTitle: 'Supplier Portfolio Risk Assessment',
      riskDescription: `Portfolio of ${suppliers.length} active suppliers with $${totalSpend.toLocaleString()} annual spend. ${singleSourceCount} single-source dependencies. ${highRiskSuppliers} high-risk suppliers.`,
      severity: singleSourceCount > 5 || highRiskSuppliers > 10 ? RiskSeverity.HIGH : RiskSeverity.MEDIUM,
      status: RiskStatus.IDENTIFIED,
      predictionHorizon: PredictionHorizon.MEDIUM_TERM,
      predictedOnsetDate: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
      probability: Math.min(90, 30 + singleSourceCount * 5 + highRiskSuppliers * 3),
      potentialImpact: totalSpend * 0.15,
      impactCurrency: 'USD',
      impactBreakdown: { financial: 0.5, operational: 0.3, strategic: 0.2 },
      riskDrivers: [
        { driver: 'Single source dependencies', category: 'strategic', weight: 0.3, currentValue: singleSourceCount, threshold: 3, trend: 'stable', dataSource: 'supplier_intelligence' },
        { driver: 'High-risk supplier count', category: 'operational', weight: 0.25, currentValue: highRiskSuppliers, threshold: 5, trend: 'stable', dataSource: 'risk_assessments' },
        { driver: 'Portfolio concentration', category: 'financial', weight: 0.2, currentValue: concentrationRisk, threshold: 40, trend: 'stable', dataSource: 'spend_analytics' },
      ],
      leadingIndicators: [
        { indicator: 'Supplier risk score distribution', currentValue: highRiskSuppliers, threshold: 5, frequency: 'monthly', dataSource: 'risk_engine', lastUpdated: new Date() },
        { indicator: 'Portfolio HHI', currentValue: concentrationRisk, threshold: 40, frequency: 'quarterly', dataSource: 'spend_analytics', lastUpdated: new Date() },
      ],
      aiAnalysis: {
        modelVersion: 'portfolio_v1',
        confidence: 0.85,
        keyFactors: [
          { factor: 'Single source count', importance: 0.35, direction: 'negative' },
          { factor: 'High-risk supplier ratio', importance: 0.30, direction: 'negative' },
          { factor: 'Geographic concentration', importance: 0.20, direction: 'negative' },
          { factor: 'Category concentration', importance: 0.15, direction: 'negative' },
        ],
        scenarioAnalysis: [
          { scenario: 'Status quo', probability: 0.6, impact: totalSpend * 0.05, description: 'Current risk levels persist' },
          { scenario: 'Major disruption', probability: 0.2, impact: totalSpend * 0.25, description: 'Key supplier failure cascades' },
          { scenario: 'Risk mitigation success', probability: 0.2, impact: totalSpend * 0.02, description: 'Diversification reduces exposure' },
        ],
        similarHistoricalEvents: [],
      },
      mitigation: {
        strategies: [
          { strategy: 'Supplier diversification program', type: 'reduce', cost: 1000000, effectiveness: 0.8, implementationTime: '12 months', owner: 'procurement', status: 'planned', kpis: ['single_source_reduction'] },
          { strategy: 'Risk-based supplier segmentation', type: 'reduce', cost: 200000, effectiveness: 0.7, implementationTime: '3 months', owner: 'supplier_mgmt', status: 'planned', kpis: ['segmentation_complete'] },
          { strategy: 'Portfolio insurance', type: 'transfer', cost: 500000, effectiveness: 0.6, implementationTime: '6 months', owner: 'risk_mgmt', status: 'planned', kpis: ['coverage_amount'] },
        ],
        residualRisk: 25,
        costBenefitRatio: 5.2,
        recommendedStrategy: 'reduce',
      },
      monitoring: {
        kpis: [
          { kpi: 'Single source count', threshold: 3, frequency: 'monthly', alertEnabled: true },
          { kpi: 'High-risk supplier %', threshold: 10, frequency: 'monthly', alertEnabled: true },
          { kpi: 'Portfolio HHI', threshold: 40, frequency: 'quarterly', alertEnabled: true },
        ],
        dataSources: ['supplier_intelligence', 'spend_analytics', 'risk_engine'],
        reviewCadence: 'monthly',
        escalationThreshold: 70,
      },
      createdById: userId,
      assignedToId: userId,
    });

    return this.assessmentRepository.save(assessment);
  }

  private async calculatePortfolioConcentration(organizationId: string): Promise<number> {
    // Herfindahl-Hirschman Index calculation
    const spendBySupplier = await this.getSpendBySupplier(organizationId, '12m');
    const spendValues = Object.values(spendBySupplier);
    const totalSpend = spendValues.reduce((a, b) => a + b, 0);

    if (totalSpend === 0) return 0;

    const hhi = spendValues.reduce((sum, spend) => {
      const share = spend / totalSpend;
      return sum + share * share;
    }, 0);

    return Math.round(hhi * 10000); // Convert to standard HHI scale (0-10000)
  }

  // Scenario Analysis
  async runStressTest(organizationId: string, scenarioParams: any, userId: string): Promise<PredictiveRiskScenario> {
    const scenario = this.scenarioRepository.create({
      organizationId,
      name: scenarioParams.name || `Stress Test ${new Date().toISOString().split('T')[0]}`,
      description: scenarioParams.description,
      scenarioType: 'stress_test',
      status: 'running',
      parameters: scenarioParams,
      createdById: userId,
    });

    await this.scenarioRepository.save(scenario);

    try {
      // Run Monte Carlo simulation
      const results = await this.runMonteCarloSimulation(scenarioParams, organizationId);
      scenario.results = results;
      scenario.status = 'completed';
      scenario.completedAt = new Date();
      
      await this.scenarioRepository.save(scenario);
      return scenario;
    } catch (error) {
      scenario.status = 'draft';
      await this.scenarioRepository.save(scenario);
      throw error;
    }
  }

  private async runMonteCarloSimulation(params: any, organizationId: string): Promise<any> {
    // Simplified Monte Carlo - in production use proper simulation engine
    const iterations = params.iterations || 10000;
    const losses: number[] = [];

    for (let i = 0; i < iterations; i++) {
      let totalLoss = 0;
      
      for (const factor of params.riskFactors) {
        const loss = this.sampleDistribution(factor.distribution, factor.parameters);
        totalLoss += loss;
      }
      
      losses.push(totalLoss);
    }

    losses.sort((a, b) => a - b);
    const expectedLoss = losses.reduce((a, b) => a + b, 0) / losses.length;
    const var95 = losses[Math.floor(losses.length * 0.95)];
    const var99 = losses[Math.floor(losses.length * 0.99)];
    const expectedShortfall = losses.slice(Math.floor(losses.length * 0.95)).reduce((a, b) => a + b, 0) / (losses.length * 0.05);

    return {
      summary: {
        expectedLoss: Math.round(expectedLoss),
        var95: Math.round(var95),
        var99: Math.round(var99),
        expectedShortfall: Math.round(expectedShortfall),
        maxLoss: Math.round(losses[losses.length - 1]),
        probabilityOfLoss: losses.filter(l => l > 0).length / losses.length,
      },
      riskContributions: params.riskFactors.map((f: any) => ({
        riskCategory: f.factor,
        contribution: Math.random() * expectedLoss * 0.3,
        percentage: Math.random() * 30,
      })),
      tailEvents: [
        { scenario: 'Perfect storm', probability: 0.01, loss: losses[Math.floor(losses.length * 0.99)], description: 'Multiple simultaneous risk events' },
        { scenario: 'Key supplier failure', probability: 0.05, loss: losses[Math.floor(losses.length * 0.95)], description: 'Critical single-source supplier fails' },
      ],
      sensitivityAnalysis: params.riskFactors.map((f: any) => ({
        factor: f.factor,
        elasticity: Math.random() * 2,
        impact: Math.random() * expectedLoss * 0.5,
      })),
      mitigationImpact: [
        { mitigation: 'Diversification', lossReduction: expectedLoss * 0.4, cost: 1000000, roi: 3.5 },
        { mitigation: 'Insurance', lossReduction: expectedLoss * 0.3, cost: 500000, roi: 2.8 },
        { mitigation: 'Safety stock', lossReduction: expectedLoss * 0.2, cost: 300000, roi: 2.2 },
      ],
    };
  }

  private sampleDistribution(distribution: string, params: Record<string, number>): number {
    switch (distribution) {
      case 'normal':
        return this.boxMuller(params.mean || 0, params.stdDev || 1);
      case 'lognormal':
        return Math.exp(this.boxMuller(params.mean || 0, params.stdDev || 1));
      case 'uniform':
        return params.min + Math.random() * (params.max - params.min);
      case 'exponential':
        return -Math.log(Math.random()) / (params.lambda || 1);
      case 'poisson':
        return this.poissonSample(params.lambda || 1);
      default:
        return 0;
    }
  }

  private boxMuller(mean: number, stdDev: number): number {
    const u1 = Math.random();
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return mean + z * stdDev;
  }

  private poissonSample(lambda: number): number {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.random();
    } while (p > L);
    return k - 1;
  }

  // Scheduled Risk Monitoring
  @Cron(CronExpression.EVERY_6_HOURS)
  async monitorRiskIndicators(): Promise<void> {
    this.logger.log('Monitoring risk indicators');
    
    const organizations = await this.orgRepository.find({ where: { is_active: true } });
    
    for (const org of organizations) {
      try {
        // Check leading indicators for active assessments
        const activeAssessments = await this.assessmentRepository.find({
          where: { 
            organizationId: org.id,
            status: In([RiskStatus.IDENTIFIED, RiskStatus.MONITORING, RiskStatus.MITIGATING]),
          },
        });

        for (const assessment of activeAssessments) {
          await this.checkLeadingIndicators(assessment);
        }
      } catch (error) {
        this.logger.error(`Risk monitoring failed for org ${org.id}:`, error);
      }
    }
  }

  private async checkLeadingIndicators(assessment: PredictiveRiskAssessment): Promise<void> {
    // In production, fetch actual indicator values from data sources
    // For now, simulate indicator checks
    for (const indicator of assessment.leadingIndicators) {
      // Simulate value change
      const newValue = indicator.currentValue + (Math.random() - 0.5) * 10;
      const breached = indicator.threshold > 0 ? 
        (indicator.currentValue < indicator.threshold && newValue >= indicator.threshold) ||
        (indicator.currentValue > indicator.threshold && newValue <= indicator.threshold) :
        false;

      if (breached) {
        // Create alert
        const alert = this.alertRepository.create({
          organizationId: assessment.organizationId,
          assessmentId: assessment.id,
          title: `Leading Indicator Breach: ${indicator.indicator}`,
          message: `${indicator.indicator} crossed threshold ${indicator.threshold}. Current: ${newValue.toFixed(1)}`,
          severity: assessment.severity,
          status: 'open',
          triggerDetails: {
            indicator: indicator.indicator,
            previousValue: indicator.currentValue,
            currentValue: newValue,
            threshold: indicator.threshold,
            breachType: 'threshold_crossed',
            confidence: assessment.aiAnalysis.confidence,
          },
          context: {
            affectedEntities: [{ type: 'supplier', id: assessment.supplierId, name: assessment.entityName, impact: 'medium' }],
            correlatedAlerts: [],
            businessImpact: { financial: assessment.potentialImpact * 0.1, operational: 'Medium', timeline: 'immediate' },
            recommendedActions: [{ action: 'Review risk assessment', priority: 1, owner: assessment.assignedToId, deadline: new Date(Date.now() + 24 * 60 * 60 * 1000) }],
          },
          timeline: [{ timestamp: new Date(), event: 'indicator_breach', actor: 'system', actorType: 'system', details: { indicator: indicator.indicator } }],
        });

        await this.alertRepository.save(alert);
        
        // Update indicator
        indicator.currentValue = newValue;
        indicator.lastUpdated = new Date();
        await this.assessmentRepository.save(assessment);
      }
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async runDailyRiskAssessments(): Promise<void> {
    this.logger.log('Running daily risk assessments for critical suppliers');
    
    const organizations = await this.orgRepository.find({ where: { is_active: true } });
    
    for (const org of organizations) {
      const criticalSuppliers = await this.supplierRepository
        .createQueryBuilder('s')
        .innerJoin('s.intelligence', 'i')
        .where('s.organizationId = :orgId', { orgId: org.id })
        .andWhere('i.riskScore > 70')
        .andWhere('s.status = :status', { status: 'active' })
        .take(20)
        .getMany();

      for (const supplier of criticalSuppliers) {
        try {
          await this.assessSupplierRisk(supplier.id, org.id, 'system');
        } catch (error) {
          this.logger.error(`Daily risk assessment failed for supplier ${supplier.id}:`, error);
        }
      }
    }
  }

  // Public API
  async getAssessment(id: string): Promise<PredictiveRiskAssessment> {
    return this.assessmentRepository.findOne({ 
      where: { id }, 
      relations: ['organization', 'supplier', 'createdBy', 'assignedTo', 'reviewedBy'] 
    });
  }

  async listAssessments(filters: any): Promise<PredictiveRiskAssessment[]> {
    const query = this.assessmentRepository.createQueryBuilder('assessment')
      .where('assessment.organizationId = :organizationId', { organizationId: filters.organizationId })
      .leftJoinAndSelect('assessment.supplier', 'supplier')
      .leftJoinAndSelect('assessment.assignedTo', 'assignedTo');

    if (filters.entityType) query.andWhere('assessment.entityType = :entityType', { entityType: filters.entityType });
    if (filters.entityId) query.andWhere('assessment.entityId = :entityId', { entityId: filters.entityId });
    if (filters.supplierId) query.andWhere('assessment.supplierId = :supplierId', { supplierId: filters.supplierId });
    if (filters.riskCategory) query.andWhere('assessment.riskCategory = :riskCategory', { riskCategory: filters.riskCategory });
    if (filters.severity) query.andWhere('assessment.severity = :severity', { severity: filters.severity });
    if (filters.status) query.andWhere('assessment.status = :status', { status: filters.status });
    if (filters.predictionHorizon) query.andWhere('assessment.predictionHorizon = :predictionHorizon', { predictionHorizon: filters.predictionHorizon });

    return query.orderBy('assessment.severity', 'DESC')
      .addOrderBy('assessment.probability', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  async getAlerts(filters: any): Promise<PredictiveRiskAlert[]> {
    const query = this.alertRepository.createQueryBuilder('alert')
      .where('alert.organizationId = :organizationId', { organizationId: filters.organizationId })
      .leftJoinAndSelect('alert.assessment', 'assessment')
      .leftJoinAndSelect('alert.assignedTo', 'assignedTo');

    if (filters.assessmentId) query.andWhere('alert.assessmentId = :assessmentId', { assessmentId: filters.assessmentId });
    if (filters.severity) query.andWhere('alert.severity = :severity', { severity: filters.severity });
    if (filters.status) query.andWhere('alert.status = :status', { status: filters.status });

    return query.orderBy('alert.triggeredAt', 'DESC')
      .skip(filters.offset || 0)
      .take(filters.limit || 50)
      .getMany();
  }

  async acknowledgeAlert(alertId: string, userId: string): Promise<PredictiveRiskAlert> {
    const alert = await this.alertRepository.findOne({ where: { id: alertId } });
    if (!alert) throw new Error('Alert not found');

    alert.status = 'acknowledged';
    alert.acknowledgedById = userId;
    alert.acknowledgedAt = new Date();
    alert.timeline.push({
      timestamp: new Date(),
      event: 'acknowledged',
      actor: userId,
      actorType: 'user',
      details: {},
    });

    return this.alertRepository.save(alert);
  }

  async getAlert(id: string): Promise<PredictiveRiskAlert> {
    return this.alertRepository.findOne({
      where: { id },
      relations: ['organization', 'assessment', 'assignedTo', 'acknowledgedBy'],
    });
  }

  async updateAlertStatus(id: string, status: string): Promise<PredictiveRiskAlert> {
    const alert = await this.alertRepository.findOne({ where: { id } });
    if (!alert) throw new Error('Alert not found');
    alert.status = status as PredictiveRiskAlert['status'];
    alert.timeline.push({
      timestamp: new Date(),
      event: 'status_changed',
      actor: 'user',
      actorType: 'user',
      details: { newStatus: status },
    });
    if (status === 'resolved') alert.resolvedAt = new Date();
    return this.alertRepository.save(alert);
  }

  async getModels(organizationId: string): Promise<PredictiveRiskModel[]> {
    return this.modelRepository.find({ 
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getModel(id: string): Promise<PredictiveRiskModel> {
    return this.modelRepository.findOne({
      where: { id },
      relations: ['organization', 'createdBy'],
    });
  }

  async getScenarios(organizationId: string): Promise<PredictiveRiskScenario[]> {
    return this.scenarioRepository.find({ 
      where: { organizationId },
      order: { createdAt: 'DESC' },
    });
  }

  async getScenario(id: string): Promise<PredictiveRiskScenario> {
    return this.scenarioRepository.findOne({
      where: { id },
      relations: ['organization', 'createdBy'],
    });
  }

  async getAggregateRiskScore(organizationId: string): Promise<any> {
    const assessments = await this.assessmentRepository.find({
      where: { organizationId, status: In([RiskStatus.IDENTIFIED, RiskStatus.MONITORING, RiskStatus.MITIGATING]) },
    });

    const byCategory = assessments.reduce((acc, a) => {
      if (!acc[a.riskCategory]) acc[a.riskCategory] = { count: 0, maxSeverity: RiskSeverity.LOW, avgProbability: 0 };
      acc[a.riskCategory].count++;
      acc[a.riskCategory].maxSeverity = this.maxSeverity(acc[a.riskCategory].maxSeverity, a.severity);
      acc[a.riskCategory].avgProbability = (acc[a.riskCategory].avgProbability * (acc[a.riskCategory].count - 1) + a.probability) / acc[a.riskCategory].count;
      return acc;
    }, {} as Record<string, any>);

    const overallScore = assessments.length > 0
      ? assessments.reduce((sum, a) => sum + a.probability * this.severityWeight(a.severity), 0) / assessments.length
      : 0;

    return {
      overallScore: Math.round(overallScore),
      byCategory,
      criticalCount: assessments.filter(a => a.severity === RiskSeverity.CRITICAL).length,
      highCount: assessments.filter(a => a.severity === RiskSeverity.HIGH).length,
      totalAssessments: assessments.length,
    };
  }

  private maxSeverity(a: RiskSeverity, b: RiskSeverity): RiskSeverity {
    const order = [RiskSeverity.LOW, RiskSeverity.MEDIUM, RiskSeverity.HIGH, RiskSeverity.CRITICAL];
    return order.indexOf(a) > order.indexOf(b) ? a : b;
  }

  private severityWeight(severity: RiskSeverity): number {
    switch (severity) {
      case RiskSeverity.CRITICAL: return 4;
      case RiskSeverity.HIGH: return 3;
      case RiskSeverity.MEDIUM: return 2;
      case RiskSeverity.LOW: return 1;
    }
  }

  async getSupplyChainRiskIndex(organizationId: string): Promise<number> {
    const aggregate = await this.getAggregateRiskScore(organizationId);
    return Math.min(100, aggregate.overallScore * 1.2);
  }

  async getRiskHeatmap(organizationId: string): Promise<any> {
    const assessments = await this.assessmentRepository.find({
      where: { organizationId, entityType: 'supplier' },
      relations: ['supplier'],
    });

    return assessments.map(a => ({
      supplierId: a.supplierId,
      supplierName: a.supplier?.name || a.entityName,
      riskCategory: a.riskCategory,
      severity: a.severity,
      probability: a.probability,
      impact: a.potentialImpact,
      coordinates: { x: a.probability, y: a.potentialImpact / 1000000 },
    }));
  }
}
