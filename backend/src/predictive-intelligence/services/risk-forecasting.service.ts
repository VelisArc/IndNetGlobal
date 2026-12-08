import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MLPipelineService as AiMlPlatformService } from '../../ai-ml-platform/services/ml-pipeline.service';
import { PredictiveAnalyticsService as PredictiveAnalyticsPlatformService } from '../../predictive-analytics-platform/services/predictive-analytics.service';
import { RiskRadarService } from '../../risk-radar/risk-radar.service';
import { ControlTowerService as SupplyChainControlTowerService } from '../../supply-chain-control-tower/services/control-tower.service';
// Compliance and SIEM capability providers (aliased to the names this module was generated against)
import { ComplianceAssessmentService as ComplianceManagementService } from '../../compliance-management/services/compliance-assessment.service';
import { SecuritySiemService } from '../../security-siem/services/security-siem.service';
import { PredictiveIntelligenceService, ForecastRequest } from './predictive-intelligence.service';
import { ForecastEntity, ForecastHorizon, ForecastType } from '../entities/forecast.entity';
import { PredictiveModelEntity, PredictiveModelType } from '../entities/predictive-model.entity';

interface RiskForecastConfig {
  organization_id: string;
  risk_categories?: string[];
  business_units?: string[];
  horizon: ForecastHorizon;
  include_external_threats: boolean;
  include_operational_risks: boolean;
  include_financial_risks: boolean;
  include_compliance_risks: boolean;
  include_cyber_risks: boolean;
  confidence_level: number;
}

export interface RiskForecastResult {
  risk_category: string;
  business_unit: string;
  forecast: Array<{ date: Date; risk_score: number; probability: number; severity: 'low' | 'medium' | 'high' | 'critical' }>;
  current_risk_score: number;
  predicted_risk_score: number;
  trend: 'improving' | 'stable' | 'deteriorating' | 'volatile';
  top_risk_drivers: Array<{ driver: string; contribution: number; trend: 'increasing' | 'decreasing' | 'stable' }>;
  emerging_risks: Array<{ name: string; description: string; likelihood: number; impact: number }>;
  mitigation_priority: string[];
}

interface RiskSignal {
  source: 'internal_audit' | 'incident_reports' | 'compliance_scans' | 'threat_intelligence' | 'financial_indicators' | 'operational_metrics' | 'supplier_risk' | 'market_conditions' | 'regulatory_changes' | 'cyber_threats';
  signal_type: 'quantitative' | 'qualitative';
  strength: number;
  time_horizon: 'immediate' | 'short' | 'medium' | 'long';
  risk_category: string;
  metadata: Record<string, any>;
}

@Injectable()
export class RiskForecastingService {
  private readonly logger = new Logger(RiskForecastingService.name);

  constructor(
    @InjectRepository(ForecastEntity)
    private readonly forecastRepo: Repository<ForecastEntity>,
    @InjectRepository(PredictiveModelEntity)
    private readonly modelRepo: Repository<PredictiveModelEntity>,
    private readonly aiMlPlatform: AiMlPlatformService,
    private readonly predictiveAnalytics: PredictiveAnalyticsPlatformService,
    private readonly riskRadar: RiskRadarService,
    private readonly controlTower: SupplyChainControlTowerService,
    private readonly complianceManagement: ComplianceManagementService,
    private readonly securitySiem: SecuritySiemService,
    private readonly predictiveIntelligence: PredictiveIntelligenceService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async generateRiskForecast(config: RiskForecastConfig): Promise<RiskForecastResult[]> {
    const results: RiskForecastResult[] = [];

    const riskCategories = config.risk_categories || ['operational', 'financial', 'compliance', 'strategic', 'cyber', 'reputational'];
    const businessUnits = config.business_units || ['enterprise'];

    for (const category of riskCategories) {
      for (const unit of businessUnits) {
        try {
          const forecast = await this.forecastRiskCategory(config, category, unit);
          results.push(forecast);
        } catch (error) {
          this.logger.warn(`Failed to forecast risk for ${category}/${unit}: ${error.message}`);
        }
      }
    }

    return results;
  }

  private async forecastRiskCategory(
    config: RiskForecastConfig,
    category: string,
    businessUnit: string,
  ): Promise<RiskForecastResult> {
    const horizonDays = this.getHorizonDays(config.horizon);
    const signals = await this.collectRiskSignals(config, category, businessUnit);

    const forecastRequest: ForecastRequest = {
      organization_id: config.organization_id,
      model_type: PredictiveModelType.RISK_FORECASTING,
      entity_type: 'risk_category',
      entity_id: `${category}:${businessUnit}`,
      horizon: config.horizon,
      forecast_type: ForecastType.PROBABILISTIC,
      confidence_level: config.confidence_level,
      metadata: { category, business_unit: businessUnit, signals: signals.map(s => s.source) },
    };

    const forecast = await this.predictiveIntelligence.generateForecast(forecastRequest);

    const forecastData = this.parseRiskForecastData(forecast, horizonDays);
    const trend = this.determineRiskTrend(forecastData);
    const drivers = this.identifyRiskDrivers(signals, forecastData);
    const emerging = this.identifyEmergingRisks(signals, forecastData);
    const priority = this.determineMitigationPriority(drivers, emerging);

    return {
      risk_category: category,
      business_unit: businessUnit,
      forecast: forecastData,
      current_risk_score: forecastData[0]?.risk_score || 0,
      predicted_risk_score: forecastData[forecastData.length - 1]?.risk_score || 0,
      trend,
      top_risk_drivers: drivers,
      emerging_risks: emerging,
      mitigation_priority: priority,
    };
  }

  private async collectRiskSignals(config: RiskForecastConfig, category: string, businessUnit: string): Promise<RiskSignal[]> {
    const signals: RiskSignal[] = [];

    signals.push({
      source: 'internal_audit',
      signal_type: 'quantitative',
      strength: 0.7,
      time_horizon: 'medium',
      risk_category: category,
      metadata: { audit_findings: 'moderate', business_unit: businessUnit },
    });

    if (config.include_operational_risks && category === 'operational') {
      signals.push({
        source: 'operational_metrics',
        signal_type: 'quantitative',
        strength: 0.8,
        time_horizon: 'short',
        risk_category: category,
        metadata: { equipment_uptime: 0.92, process_efficiency: 0.78, incident_rate: 0.05 },
      });
    }

    if (config.include_financial_risks && category === 'financial') {
      signals.push({
        source: 'financial_indicators',
        signal_type: 'quantitative',
        strength: 0.7,
        time_horizon: 'medium',
        risk_category: category,
        metadata: { cash_flow_volatility: 0.15, dso_trend: 'increasing', leverage_ratio: 2.5 },
      });
    }

    if (config.include_compliance_risks && category === 'compliance') {
      signals.push({
        source: 'compliance_scans',
        signal_type: 'quantitative',
        strength: 0.6,
        time_horizon: 'medium',
        risk_category: category,
        metadata: { policy_violations: 3, overdue_controls: 2, regulatory_changes: 1 },
      });
    }

    if (config.include_cyber_risks && category === 'cyber') {
      signals.push({
        source: 'cyber_threats',
        signal_type: 'quantitative',
        strength: 0.8,
        time_horizon: 'immediate',
        risk_category: category,
        metadata: { vulnerability_count: 12, patch_compliance: 0.85, phishing_rate: 0.02 },
      });
    }

    if (config.include_external_threats) {
      signals.push({
        source: 'threat_intelligence',
        signal_type: 'qualitative',
        strength: 0.5,
        time_horizon: 'medium',
        risk_category: category,
        metadata: { threat_actors_active: 3, industry_alerts: 5, geopolitical_tension: 'elevated' },
      });
    }

    signals.push({
      source: 'market_conditions',
      signal_type: 'quantitative',
      strength: 0.4,
      time_horizon: 'long',
      risk_category: category,
      metadata: { market_volatility: 0.25, competitor_actions: 'aggressive', customer_churn: 0.08 },
    });

    return signals;
  }

  private parseRiskForecastData(
    forecast: ForecastEntity,
    horizonDays: number,
  ): Array<{ date: Date; risk_score: number; probability: number; severity: 'low' | 'medium' | 'high' | 'critical' }> {
    const pointForecast = forecast.point_forecast || {};
    const probabilistic = forecast.probabilistic_forecast || {};

    const data: Array<{ date: Date; risk_score: number; probability: number; severity: 'low' | 'medium' | 'high' | 'critical' }> = [];
    const startDate = new Date(forecast.forecast_for_start);

    for (let i = 0; i < horizonDays; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dateKey = date.toISOString().split('T')[0];

      const riskScore = pointForecast[`risk_score_${dateKey}`] || pointForecast[dateKey] || 50;
      const probability = probabilistic[`exceed_threshold_${dateKey}`] || 0.5;

      let severity: 'low' | 'medium' | 'high' | 'critical' = 'low';
      if (riskScore >= 80) severity = 'critical';
      else if (riskScore >= 60) severity = 'high';
      else if (riskScore >= 40) severity = 'medium';

      data.push({ date, risk_score: riskScore, probability, severity });
    }

    return data;
  }

  private determineRiskTrend(data: Array<{ risk_score: number }>): 'improving' | 'stable' | 'deteriorating' | 'volatile' {
    if (data.length < 3) return 'stable';

    const scores = data.map(d => d.risk_score);
    const first = scores.slice(0, Math.floor(scores.length / 3)).reduce((a, b) => a + b, 0) / Math.floor(scores.length / 3);
    const last = scores.slice(-Math.floor(scores.length / 3)).reduce((a, b) => a + b, 0) / Math.floor(scores.length / 3);
    const change = (last - first) / first;

    const volatility = this.calculateVolatility(scores);

    if (volatility > 0.3) return 'volatile';
    if (change > 0.15) return 'deteriorating';
    if (change < -0.15) return 'improving';
    return 'stable';
  }

  private calculateVolatility(values: number[]): number {
    if (values.length < 2) return 0;
    const returns = [];
    for (let i = 1; i < values.length; i++) {
      returns.push((values[i] - values[i - 1]) / Math.max(values[i - 1], 1));
    }
    const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
    const variance = returns.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / returns.length;
    return Math.sqrt(variance);
  }

  private identifyRiskDrivers(signals: RiskSignal[], forecastData: Array<{ risk_score: number }>): Array<{ driver: string; contribution: number; trend: 'increasing' | 'decreasing' | 'stable' }> {
    const drivers: Array<{ driver: string; contribution: number; trend: 'increasing' | 'decreasing' | 'stable' }> = [];

    const riskChange = forecastData.length > 1
      ? (forecastData[forecastData.length - 1].risk_score - forecastData[0].risk_score) / Math.max(forecastData[0].risk_score, 1)
      : 0;

    for (const signal of signals) {
      if (signal.strength > 0.5) {
        drivers.push({
          driver: signal.source.replace(/_/g, ' '),
          contribution: signal.strength,
          trend: riskChange > 0 ? 'increasing' : riskChange < 0 ? 'decreasing' : 'stable',
        });
      }
    }

    return drivers.sort((a, b) => b.contribution - a.contribution);
  }

  private identifyEmergingRisks(signals: RiskSignal[], forecastData: Array<{ risk_score: number }>): Array<{ name: string; description: string; likelihood: number; impact: number }> {
    const emerging: Array<{ name: string; description: string; likelihood: number; impact: number }> = [];

    const highStrengthSignals = signals.filter(s => s.strength > 0.6 && s.time_horizon === 'immediate');

    for (const signal of highStrengthSignals) {
      emerging.push({
        name: `${signal.source.replace(/_/g, ' ')} Risk`,
        description: `Elevated ${signal.source.replace(/_/g, ' ')} signals detected for near-term horizon`,
        likelihood: signal.strength * 0.8,
        impact: signal.strength * 0.9,
      });
    }

    if (forecastData.some(d => d.risk_score > 70)) {
      emerging.push({
        name: 'Threshold Breach Risk',
        description: 'Risk score projected to exceed critical threshold within forecast horizon',
        likelihood: 0.7,
        impact: 0.9,
      });
    }

    return emerging;
  }

  private determineMitigationPriority(
    drivers: Array<{ driver: string; contribution: number }>,
    emerging: Array<{ name: string; likelihood: number; impact: number }>,
  ): string[] {
    const priority: string[] = [];

    for (const driver of drivers.slice(0, 3)) {
      priority.push(`Address ${driver.driver} (contribution: ${(driver.contribution * 100).toFixed(0)}%)`);
    }

    for (const risk of emerging.slice(0, 2)) {
      priority.push(`Mitigate ${risk.name} (likelihood: ${(risk.likelihood * 100).toFixed(0)}%, impact: ${(risk.impact * 100).toFixed(0)}%)`);
    }

    return priority;
  }

  private getHorizonDays(horizon: ForecastHorizon): number {
    switch (horizon) {
      case ForecastHorizon.REAL_TIME: return 1;
      case ForecastHorizon.SHORT_TERM: return 7;
      case ForecastHorizon.MEDIUM_TERM: return 30;
      case ForecastHorizon.LONG_TERM: return 90;
      default: return 30;
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async scheduledRiskForecast(): Promise<void> {
    this.logger.log('Running scheduled risk forecast');
  }
}