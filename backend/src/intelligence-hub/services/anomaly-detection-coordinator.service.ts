import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { AnomalyAlertEntity, AnomalyType, AnomalySeverity, AnomalyStatus, DetectionMethod } from '../entities/anomaly-alert.entity';
import { InsightEntity, InsightType, InsightSeverity, InsightStatus, InsightSource } from '../entities/insight.entity';
import { IntelligenceHubEntity, IntelligenceModuleType, IntelligenceStatus } from '../entities/intelligence-hub.entity';

interface DetectionConfig {
  module: string;
  entity_types: string[];
  metrics: Array<{
    name: string;
    methods: DetectionMethod[];
    thresholds: Record<string, number>;
    lookback_periods: number[];
    seasonality: boolean;
  }>;
  ml_models: string[];
  correlation_rules: string[];
}

export interface DetectionResult {
  anomalies: Array<{
    anomaly_type: AnomalyType;
    severity: AnomalySeverity;
    entity_type: string;
    entity_id: string;
    metric_name: string;
    metric_value: number;
    expected_value: number;
    deviation_score: number;
    confidence_score: number;
    contributing_factors: any[];
    root_cause_hypothesis: string;
    detection_method: DetectionMethod;
    model_version?: string;
  }>;
  processing_time_ms: number;
  records_analyzed: number;
}

@Injectable()
export class AnomalyDetectionCoordinatorService implements OnModuleInit {
  private readonly logger = new Logger(AnomalyDetectionCoordinatorService.name);
  private detectionConfigs: Map<string, DetectionConfig> = new Map();
  private modelEndpoints: Map<string, string> = new Map();
  private detectionStats: Map<string, { runs: number; anomalies_found: number; avg_time_ms: number }> = new Map();

  constructor(
    @InjectRepository(AnomalyAlertEntity)
    private readonly anomalyRepo: Repository<AnomalyAlertEntity>,
    @InjectRepository(InsightEntity)
    private readonly insightRepo: Repository<InsightEntity>,
    @InjectRepository(IntelligenceHubEntity)
    private readonly hubRepo: Repository<IntelligenceHubEntity>,
    private readonly dataSource: DataSource,
    private readonly config: ConfigService,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.loadDetectionConfigs();
      await this.loadModelEndpoints();
      this.logger.log(`Anomaly Detection Coordinator initialized with ${this.detectionConfigs.size} module configs`);
    } catch (error) {
      this.logger.warn(`Non-fatal onModuleInit error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private async loadDetectionConfigs(): Promise<void> {
    const hubs = await this.hubRepo.find({ where: { status: IntelligenceStatus.ACTIVE } });

    for (const hub of hubs) {
      const moduleConfig = this.getDefaultDetectionConfig(hub.module_type);
      const customConfig = hub.configuration?.anomaly_detection;
      if (customConfig) {
        Object.assign(moduleConfig, customConfig);
      }
      this.detectionConfigs.set(hub.module_type, moduleConfig);
    }
  }

  private getDefaultDetectionConfig(moduleType: IntelligenceModuleType): DetectionConfig {
    const baseMetrics = [
      { name: 'volume', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_ISOLATION_FOREST], thresholds: { z_score: 3, iqr_multiplier: 1.5 }, lookback_periods: [7, 30], seasonality: true },
      { name: 'value', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_AUTOENCODER], thresholds: { z_score: 3 }, lookback_periods: [7, 30], seasonality: true },
      { name: 'rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_PROPHET], thresholds: { z_score: 2.5 }, lookback_periods: [7, 30], seasonality: true },
      { name: 'count', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_ISOLATION_FOREST], thresholds: { z_score: 3 }, lookback_periods: [7, 30], seasonality: false },
      { name: 'duration', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_LSTM], thresholds: { z_score: 3 }, lookback_periods: [7, 30], seasonality: false },
    ];

    const moduleSpecific: Record<IntelligenceModuleType, Partial<DetectionConfig>> = {
      [IntelligenceModuleType.PROCUREMENT]: {
        entity_types: ['purchase_order', 'supplier', 'contract', 'invoice'],
        metrics: [
          ...baseMetrics,
          { name: 'maverick_spend_pct', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 15 }, lookback_periods: [30], seasonality: false },
          { name: 'supplier_concentration', methods: [DetectionMethod.STATISTICAL], thresholds: { gini: 0.7 }, lookback_periods: [90], seasonality: false },
          { name: 'po_cycle_time', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_LSTM], thresholds: { z_score: 2.5 }, lookback_periods: [30], seasonality: true },
        ],
        ml_models: ['procurement-anomaly-v1', 'spend-pattern-v2'],
        correlation_rules: ['procurement-inventory', 'procurement-finance'],
      },
      [IntelligenceModuleType.INVENTORY]: {
        entity_types: ['stock_item', 'warehouse', 'location', 'batch'],
        metrics: [
          ...baseMetrics,
          { name: 'stockout_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 5 }, lookback_periods: [7, 30], seasonality: true },
          { name: 'excess_inventory', methods: [DetectionMethod.STATISTICAL], thresholds: { days_of_supply: 180 }, lookback_periods: [30], seasonality: false },
          { name: 'turnover_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_PROPHET], thresholds: { z_score: 2 }, lookback_periods: [90], seasonality: true },
        ],
        ml_models: ['inventory-anomaly-v1', 'demand-forecast-v2'],
        correlation_rules: ['inventory-procurement', 'inventory-sales'],
      },
      [IntelligenceModuleType.SUPPLY_CHAIN]: {
        entity_types: ['shipment', 'route', 'carrier', 'lane'],
        metrics: [
          ...baseMetrics,
          { name: 'otif', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 85 }, lookback_periods: [30], seasonality: true },
          { name: 'lead_time', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_LSTM], thresholds: { cv: 0.3 }, lookback_periods: [30], seasonality: false },
          { name: 'freight_cost', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_AUTOENCODER], thresholds: { z_score: 2.5 }, lookback_periods: [30], seasonality: true },
        ],
        ml_models: ['logistics-anomaly-v1', 'freight-cost-v2'],
        correlation_rules: ['supply_chain-inventory', 'supply_chain-procurement'],
      },
      [IntelligenceModuleType.FINANCE]: {
        entity_types: ['invoice', 'payment', 'account', 'budget'],
        metrics: [
          ...baseMetrics,
          { name: 'dso', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 60 }, lookback_periods: [30], seasonality: false },
          { name: 'dpo', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 90 }, lookback_periods: [30], seasonality: false },
          { name: 'cash_flow', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_PROPHET], thresholds: { z_score: 2 }, lookback_periods: [90], seasonality: true },
        ],
        ml_models: ['finance-anomaly-v1', 'cash-flow-v2'],
        correlation_rules: ['finance-procurement', 'finance-sales'],
      },
      [IntelligenceModuleType.SALES]: {
        entity_types: ['opportunity', 'account', 'quote', 'order'],
        metrics: [
          ...baseMetrics,
          { name: 'conversion_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 10 }, lookback_periods: [30], seasonality: true },
          { name: 'pipeline_velocity', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_LSTM], thresholds: { z_score: 2 }, lookback_periods: [30], seasonality: false },
          { name: 'churn_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_PROPHET], thresholds: { absolute: 5 }, lookback_periods: [90], seasonality: false },
        ],
        ml_models: ['sales-anomaly-v1', 'churn-prediction-v2'],
        correlation_rules: ['sales-marketing', 'sales-customer_success'],
      },
      [IntelligenceModuleType.OPERATIONS]: {
        entity_types: ['work_order', 'asset', 'shift', 'production_line'],
        metrics: [
          ...baseMetrics,
          { name: 'oee', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 65 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'downtime', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_ISOLATION_FOREST], thresholds: { z_score: 2.5 }, lookback_periods: [30], seasonality: true },
          { name: 'yield', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_AUTOENCODER], thresholds: { z_score: 2 }, lookback_periods: [30], seasonality: false },
        ],
        ml_models: ['operations-anomaly-v1', 'predictive-maintenance-v2'],
        correlation_rules: ['operations-maintenance', 'operations-quality'],
      },
      [IntelligenceModuleType.HR]: {
        entity_types: ['employee', 'position', 'department', 'payroll_batch'],
        metrics: [
          ...baseMetrics,
          { name: 'attrition_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_PROPHET], thresholds: { absolute: 12 }, lookback_periods: [30, 90], seasonality: true },
          { name: 'absence_rate', methods: [DetectionMethod.STATISTICAL], thresholds: { z_score: 2 }, lookback_periods: [30], seasonality: false },
          { name: 'payroll_variance', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 5 }, lookback_periods: [7, 30], seasonality: false },
        ],
        ml_models: ['hr-anomaly-v1', 'attrition-forecast-v2'],
        correlation_rules: ['hr-finance', 'hr-operations'],
      },
      [IntelligenceModuleType.RISK]: {
        entity_types: ['risk', 'control', 'incident', 'assessment'],
        metrics: [
          ...baseMetrics,
          { name: 'risk_score', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 75 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'control_effectiveness', methods: [DetectionMethod.STATISTICAL], thresholds: { z_score: 2 }, lookback_periods: [30, 90], seasonality: false },
          { name: 'incident_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_PROPHET], thresholds: { z_score: 2.5 }, lookback_periods: [30], seasonality: true },
        ],
        ml_models: ['risk-anomaly-v1'],
        correlation_rules: ['risk-compliance', 'risk-operations'],
      },
      [IntelligenceModuleType.COMPLIANCE]: {
        entity_types: ['policy', 'obligation', 'audit', 'attestation'],
        metrics: [
          ...baseMetrics,
          { name: 'overdue_obligations', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 10 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'exception_rate', methods: [DetectionMethod.STATISTICAL], thresholds: { z_score: 2 }, lookback_periods: [30], seasonality: false },
          { name: 'attestation_completeness', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 95 }, lookback_periods: [30, 90], seasonality: false },
        ],
        ml_models: ['compliance-anomaly-v1'],
        correlation_rules: ['compliance-risk', 'compliance-finance'],
      },
      [IntelligenceModuleType.SUSTAINABILITY]: {
        entity_types: ['emission_source', 'facility', 'supplier', 'initiative'],
        metrics: [
          ...baseMetrics,
          { name: 'emissions_intensity', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_PROPHET], thresholds: { z_score: 2 }, lookback_periods: [30, 90], seasonality: true },
          { name: 'renewable_share', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 40 }, lookback_periods: [30], seasonality: false },
          { name: 'waste_diversion', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 70 }, lookback_periods: [30], seasonality: false },
        ],
        ml_models: ['sustainability-anomaly-v1'],
        correlation_rules: ['sustainability-operations', 'sustainability-compliance'],
      },
      [IntelligenceModuleType.CUSTOMER]: {
        entity_types: ['customer', 'account', 'ticket', 'feedback'],
        metrics: [
          ...baseMetrics,
          { name: 'nps', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 20 }, lookback_periods: [30], seasonality: false },
          { name: 'escalation_rate', methods: [DetectionMethod.STATISTICAL], thresholds: { z_score: 2 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'sla_breach_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 5 }, lookback_periods: [7, 30], seasonality: true },
        ],
        ml_models: ['customer-anomaly-v1', 'churn-prediction-v2'],
        correlation_rules: ['customer-sales', 'customer-operations'],
      },
      [IntelligenceModuleType.LOGISTICS]: {
        entity_types: ['shipment', 'container', 'vehicle', 'dock'],
        metrics: [
          ...baseMetrics,
          { name: 'on_time_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 92 }, lookback_periods: [7, 30], seasonality: true },
          { name: 'dwell_time', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_LSTM], thresholds: { z_score: 2.5 }, lookback_periods: [30], seasonality: false },
          { name: 'cost_per_shipment', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_AUTOENCODER], thresholds: { z_score: 2 }, lookback_periods: [30], seasonality: true },
        ],
        ml_models: ['logistics-anomaly-v1', 'freight-cost-v2'],
        correlation_rules: ['logistics-supply_chain', 'logistics-operations'],
      },
      [IntelligenceModuleType.MANUFACTURING]: {
        entity_types: ['work_center', 'bom', 'routing', 'scrap_record'],
        metrics: [
          ...baseMetrics,
          { name: 'scrap_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 3 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'first_pass_yield', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 96 }, lookback_periods: [7, 30], seasonality: true },
          { name: 'changeover_time', methods: [DetectionMethod.STATISTICAL, DetectionMethod.ML_LSTM], thresholds: { z_score: 2 }, lookback_periods: [30], seasonality: false },
        ],
        ml_models: ['manufacturing-anomaly-v1', 'predictive-maintenance-v2'],
        correlation_rules: ['manufacturing-quality', 'manufacturing-operations'],
      },
      [IntelligenceModuleType.QUALITY]: {
        entity_types: ['inspection', 'defect', 'capa', 'complaint'],
        metrics: [
          ...baseMetrics,
          { name: 'defect_rate', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 2 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'capa_aging', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 45 }, lookback_periods: [30], seasonality: false },
          { name: 'audit_score', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 90 }, lookback_periods: [30, 90], seasonality: false },
        ],
        ml_models: ['quality-anomaly-v1'],
        correlation_rules: ['quality-manufacturing', 'quality-compliance'],
      },
      [IntelligenceModuleType.PROJECT]: {
        entity_types: ['project', 'milestone', 'task', 'resource_assignment'],
        metrics: [
          ...baseMetrics,
          { name: 'schedule_variance', methods: [DetectionMethod.STATISTICAL, DetectionMethod.RULE_BASED], thresholds: { absolute: 10 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'cost_variance', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 10 }, lookback_periods: [7, 30], seasonality: false },
          { name: 'milestone_adherence', methods: [DetectionMethod.STATISTICAL], thresholds: { absolute: 90 }, lookback_periods: [30], seasonality: false },
        ],
        ml_models: ['project-anomaly-v1'],
        correlation_rules: ['project-finance', 'project-operations'],
      },
    };

    return {
      module: moduleType,
      entity_types: moduleSpecific[moduleType]?.entity_types || ['entity'],
      metrics: moduleSpecific[moduleType]?.metrics || baseMetrics,
      ml_models: moduleSpecific[moduleType]?.ml_models || [],
      correlation_rules: moduleSpecific[moduleType]?.correlation_rules || [],
    };
  }

  private async loadModelEndpoints(): Promise<void> {
    try {
      const models = await this.aiMlPlatform.listModels({
        tags: ['anomaly-detection', 'isolation-forest', 'autoencoder', 'lstm', 'prophet'],
        status: 'deployed',
      });
      for (const model of models) {
        this.modelEndpoints.set(model.id, model.endpoint_url || '');
      }
    } catch (error) {
      this.logger.warn(`Could not load model endpoints: ${error.message}`);
    }
  }

  async runDetectionForModule(
    organizationId: string,
    moduleType: IntelligenceModuleType,
    timeRange?: { start: Date; end: Date },
  ): Promise<DetectionResult> {
    const startTime = Date.now();
    const config = this.detectionConfigs.get(moduleType);
    if (!config) {
      throw new Error(`No detection config for module: ${moduleType}`);
    }

    const end = timeRange?.end || new Date();
    const start = timeRange?.start || new Date(end.getTime() - 24 * 60 * 60 * 1000);

    let allAnomalies: DetectionResult['anomalies'] = [];
    let totalRecords = 0;

    for (const entityType of config.entity_types) {
      for (const metricConfig of config.metrics) {
        try {
          const anomalies = await this.detectAnomaliesForMetric(
            organizationId,
            moduleType,
            entityType,
            metricConfig,
            start,
            end,
          );
          allAnomalies.push(...anomalies);
          totalRecords += anomalies.length;
        } catch (error) {
          this.logger.error(`Error detecting anomalies for ${moduleType}.${entityType}.${metricConfig.name}: ${error.message}`);
        }
      }
    }

    const savedAnomalies: AnomalyAlertEntity[] = [];
    for (const anomaly of allAnomalies) {
      if (anomaly.confidence_score >= 50) {
        const saved = await this.anomalyRepo.save(
          this.anomalyRepo.create({
            ...anomaly,
            organization_id: organizationId,
            module: moduleType,
            status: AnomalyStatus.DETECTED,
            detected_at: new Date(),
          }),
        );
        savedAnomalies.push(saved);
        this.eventEmitter.emit('intelligence.anomaly.detected', saved);
      }
    }

    if (savedAnomalies.length > 0) {
      await this.generateAnomalyInsights(organizationId, moduleType, savedAnomalies);
    }

    this.updateDetectionStats(moduleType, Date.now() - startTime, savedAnomalies.length);

    return {
      anomalies: allAnomalies,
      processing_time_ms: Date.now() - startTime,
      records_analyzed: totalRecords,
    };
  }

  private async detectAnomaliesForMetric(
    organizationId: string,
    module: string,
    entityType: string,
    metricConfig: DetectionConfig['metrics'][0],
    start: Date,
    end: Date,
  ): Promise<DetectionResult['anomalies']> {
    const anomalies: DetectionResult['anomalies'] = [];

    try {
      const data = await this.fetchMetricData(organizationId, module, entityType, metricConfig.name, start, end);
      if (data.length < 10) return anomalies;

      for (const method of metricConfig.methods) {
        const methodAnomalies = await this.applyDetectionMethod(
          organizationId,
          module,
          entityType,
          metricConfig,
          data,
          method,
        );
        anomalies.push(...methodAnomalies);
      }
    } catch (error) {
      this.logger.error(`Error in detectAnomaliesForMetric: ${error.message}`);
    }

    return this.deduplicateAnomalies(anomalies);
  }

  private async fetchMetricData(
    organizationId: string,
    module: string,
    entityType: string,
    metricName: string,
    start: Date,
    end: Date,
  ): Promise<Array<{ entity_id: string; timestamp: Date; value: number; metadata?: Record<string, any> }>> {
    try {
      return await this.aiMlPlatform.getTimeSeriesData(organizationId, module, entityType, metricName, start, end);
    } catch {
      return [];
    }
  }

  private async applyDetectionMethod(
    organizationId: string,
    module: string,
    entityType: string,
    metricConfig: DetectionConfig['metrics'][0],
    data: Array<{ entity_id: string; timestamp: Date; value: number }>,
    method: DetectionMethod,
  ): Promise<DetectionResult['anomalies']> {
    const anomalies: DetectionResult['anomalies'] = [];
    const values = data.map((d) => d.value);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const std = Math.sqrt(values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length);

    for (const point of data) {
      let anomalyType: AnomalyType = AnomalyType.STATISTICAL_OUTLIER;
      let severity: AnomalySeverity = AnomalySeverity.LOW;
      let deviationScore = 0;
      let confidenceScore = 0;
      let expectedValue = mean;
      let rootCause = '';

      switch (method) {
        case DetectionMethod.STATISTICAL: {
          const zScore = std > 0 ? Math.abs(point.value - mean) / std : 0;
          const threshold = metricConfig.thresholds.z_score || 3;
          if (zScore > threshold) {
            anomalyType = AnomalyType.STATISTICAL_OUTLIER;
            deviationScore = zScore;
            confidenceScore = Math.min(95, 50 + zScore * 10);
            severity = zScore > 5 ? AnomalySeverity.CRITICAL : zScore > 4 ? AnomalySeverity.HIGH : zScore > 3 ? AnomalySeverity.MEDIUM : AnomalySeverity.LOW;
            rootCause = `Statistical outlier: ${zScore.toFixed(2)}σ from mean`;
          }
          break;
        }
        case DetectionMethod.RULE_BASED: {
          if (metricConfig.thresholds.absolute !== undefined) {
            if (point.value > metricConfig.thresholds.absolute) {
              anomalyType = AnomalyType.THRESHOLD_BREACH;
              deviationScore = (point.value - metricConfig.thresholds.absolute) / metricConfig.thresholds.absolute;
              confidenceScore = 90;
              severity = deviationScore > 1 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM;
              rootCause = `Threshold breach: ${point.value} > ${metricConfig.thresholds.absolute}`;
            }
          }
          break;
        }
        case DetectionMethod.ML_ISOLATION_FOREST:
        case DetectionMethod.ML_AUTOENCODER:
        case DetectionMethod.ML_LSTM:
        case DetectionMethod.ML_PROPHET: {
          try {
            const prediction = await this.aiMlPlatform.predict({
              model_id: this.findModelForMethod(module, method),
              input: { entity_id: point.entity_id, timestamp: point.timestamp, value: point.value, metric: metricConfig.name },
            });
            const anomalyScore = prediction.anomaly_score || 0;
            if (anomalyScore > 0.7) {
              anomalyType = method === DetectionMethod.ML_PROPHET ? AnomalyType.FORECAST_ERROR : AnomalyType.PATTERN_DEVIATION;
              deviationScore = anomalyScore * 10;
              confidenceScore = prediction.confidence * 100 || 70;
              severity = anomalyScore > 0.9 ? AnomalySeverity.CRITICAL : anomalyScore > 0.8 ? AnomalySeverity.HIGH : AnomalySeverity.MEDIUM;
              expectedValue = prediction.expected_value || mean;
              rootCause = `ML model (${method}) detected anomaly with score ${anomalyScore.toFixed(2)}`;
            }
          } catch {
            // ML model might not be available
          }
          break;
        }
      }

      if (deviationScore > 0) {
        anomalies.push({
          anomaly_type: anomalyType,
          severity,
          entity_type: entityType,
          entity_id: point.entity_id,
          metric_name: metricConfig.name,
          metric_value: point.value,
          expected_value: expectedValue,
          deviation_score: deviationScore,
          confidence_score: confidenceScore,
          contributing_factors: [
            { factor: 'value', value: point.value, weight: 0.5, description: 'Observed value' },
            { factor: 'expected', value: expectedValue, weight: 0.3, description: 'Expected value' },
            { factor: 'deviation', value: deviationScore, weight: 0.2, description: 'Deviation magnitude' },
          ],
          root_cause_hypothesis: rootCause,
          detection_method: method,
          model_version: this.findModelForMethod(module, method),
        });
      }
    }

    return anomalies;
  }

  private findModelForMethod(module: string, method: DetectionMethod): string {
    const config = this.detectionConfigs.get(module as IntelligenceModuleType);
    if (!config) return '';

    const methodModelMap: Record<DetectionMethod, string> = {
      [DetectionMethod.ML_ISOLATION_FOREST]: 'isolation-forest',
      [DetectionMethod.ML_AUTOENCODER]: 'autoencoder',
      [DetectionMethod.ML_LSTM]: 'lstm',
      [DetectionMethod.ML_PROPHET]: 'prophet',
      [DetectionMethod.STATISTICAL]: '',
      [DetectionMethod.RULE_BASED]: '',
      [DetectionMethod.ENSEMBLE]: '',
      [DetectionMethod.HUMAN_REPORTED]: '',
    };

    const modelSuffix = methodModelMap[method];
    if (!modelSuffix) return '';

    return config.ml_models.find((m) => m.includes(modelSuffix)) || config.ml_models[0] || '';
  }

  private deduplicateAnomalies(anomalies: DetectionResult['anomalies']): DetectionResult['anomalies'] {
    const seen = new Map<string, DetectionResult['anomalies'][0]>();
    for (const anomaly of anomalies) {
      const key = `${anomaly.entity_type}:${anomaly.entity_id}:${anomaly.metric_name}:${anomaly.anomaly_type}`;
      const existing = seen.get(key);
      if (!existing || anomaly.confidence_score > existing.confidence_score) {
        seen.set(key, anomaly);
      }
    }
    return Array.from(seen.values());
  }

  private async generateAnomalyInsights(
    organizationId: string,
    moduleType: IntelligenceModuleType,
    anomalies: AnomalyAlertEntity[],
  ): Promise<void> {
    const byType = anomalies.reduce((acc, a) => {
      acc[a.anomaly_type] = (acc[a.anomaly_type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    const byEntity = anomalies.reduce((acc, a) => {
      acc[a.entity_id] = (acc[a.entity_id] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    if (anomalies.length >= 5) {
      const insight = await this.insightRepo.save(
        this.insightRepo.create({
          organization_id: organizationId,
          module_type: moduleType,
          insight_type: InsightType.ANOMALY,
          severity: anomalies.some((a) => a.severity === AnomalySeverity.CRITICAL) ? InsightSeverity.CRITICAL : InsightSeverity.HIGH,
          status: InsightStatus.NEW,
          source: InsightSource.AI_MODEL,
          title: `Anomaly cluster detected in ${moduleType}: ${anomalies.length} anomalies`,
          description: `${anomalies.length} anomalies detected across ${Object.keys(byType).length} types and ${Object.keys(byEntity).length} entities in ${moduleType}. Top types: ${Object.entries(byType).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, c]) => `${t} (${c})`).join(', ')}.`,
          summary: `Anomaly cluster in ${moduleType}`,
          recommendation: 'Review individual anomalies in the Anomaly Alerts dashboard. Group related anomalies for root cause analysis. Consider if this indicates a systemic issue or data quality problem.',
          impact_score: Math.min(40 + anomalies.length * 3, 95),
          confidence_score: 85,
          urgency_score: anomalies.some((a) => a.severity === AnomalySeverity.CRITICAL) ? 90 : 60,
          data_points: anomalies.map((a) => ({ label: a.metric_name, value: a.metric_value })),
          affected_entities: anomalies.map((a) => ({ type: a.entity_type, id: a.entity_id })),
          tags: ['auto-generated', 'anomaly-cluster', moduleType],
          metadata: { auto_generated: true, anomaly_count: anomalies.length, types: byType },
        }),
      );
      this.eventEmitter.emit('intelligence.insight.created', insight);
    }
  }

  private updateDetectionStats(module: string, processingTime: number, anomaliesFound: number): void {
    const stats = this.detectionStats.get(module) || { runs: 0, anomalies_found: 0, avg_time_ms: 0 };
    stats.runs += 1;
    stats.anomalies_found += anomaliesFound;
    stats.avg_time_ms = (stats.avg_time_ms * (stats.runs - 1) + processingTime) / stats.runs;
    this.detectionStats.set(module, stats);
  }

  async runFullDetectionCycle(organizationId: string): Promise<Record<IntelligenceModuleType, DetectionResult>> {
    const results: Partial<Record<IntelligenceModuleType, DetectionResult>> = {};

    for (const moduleType of this.detectionConfigs.keys()) {
      try {
        results[moduleType as IntelligenceModuleType] = await this.runDetectionForModule(organizationId, moduleType as IntelligenceModuleType);
      } catch (error) {
        this.logger.error(`Detection failed for ${moduleType}: ${error.message}`);
      }
    }

    return results as Record<IntelligenceModuleType, DetectionResult>;
  }

  getDetectionStats(): Record<string, { runs: number; anomalies_found: number; avg_time_ms: number }> {
    const result: Record<string, { runs: number; anomalies_found: number; avg_time_ms: number }> = {};
    for (const [module, stats] of this.detectionStats.entries()) {
      result[module] = stats;
    }
    return result;
  }

  @Cron(CronExpression.EVERY_30_MINUTES)
  async scheduledDetection(): Promise<void> {
    const hubs = await this.hubRepo.find({ where: { status: IntelligenceStatus.ACTIVE } });
    const organizations = new Set(hubs.map((h) => h.organization_id).filter((id) => id !== 'system'));

    for (const orgId of organizations) {
      this.eventEmitter.emit('intelligence.anomaly.detection_cycle', { organization_id: orgId });
    }
  }
}