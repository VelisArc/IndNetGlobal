import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { AiMlPlatformModule } from '../ai-ml-platform/ai-ml-platform.module';
import { CrossModuleIntelligenceModule } from '../cross-module-intelligence/cross-module-intelligence.module';
import { SupplyChainControlTowerModule } from '../supply-chain-control-tower/supply-chain-control-tower.module';
import { RiskRadarModule } from '../risk-radar/risk-radar.module';
import { AdvancedAnalyticsModule } from '../advanced-analytics/advanced-analytics.module';
import { PredictiveAnalyticsPlatformModule } from '../predictive-analytics-platform/predictive-analytics-platform.module';
import { BiModule } from '../business-intelligence/bi.module';
import { FinancialAnalyticsModule } from '../financial-analytics/financial-analytics.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { CustomerHealthScoringModule } from '../customer-health-scoring/customer-health-scoring.module';
import { OperationalCockpitModule } from '../operational-cockpit/operational-cockpit.module';
import { IntelligenceHubService } from './services/intelligence-hub.service';
import { IntelligenceHubController } from './controllers/intelligence-hub.controller';
import { CrossModuleCorrelationService } from './services/cross-module-correlation.service';
import { AiInsightEngineService } from './services/ai-insight-engine.service';
import { DecisionSupportService } from './services/decision-support.service';
import { IntelligenceAggregationService } from './services/intelligence-aggregation.service';
import { AnomalyDetectionCoordinatorService } from './services/anomaly-detection-coordinator.service';
import { PredictiveScenarioService } from './services/predictive-scenario.service';
import { ExecutiveBriefingService } from './services/executive-briefing.service';
import { IntelligenceHubEntity } from './entities/intelligence-hub.entity';
import { InsightEntity } from './entities/insight.entity';
import { CorrelationRuleEntity } from './entities/correlation-rule.entity';
import { DecisionRecordEntity } from './entities/decision-record.entity';
import { ExecutiveBriefingEntity } from './entities/executive-briefing.entity';
import { PredictiveScenarioEntity } from './entities/predictive-scenario.entity';
import { AnomalyAlertEntity } from './entities/anomaly-alert.entity';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    DomainEventsModule,
    AiMlPlatformModule,
    CrossModuleIntelligenceModule,
    SupplyChainControlTowerModule,
    RiskRadarModule,
    AdvancedAnalyticsModule,
    PredictiveAnalyticsPlatformModule,
    forwardRef(() => BiModule),
    forwardRef(() => FinancialAnalyticsModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => CustomerHealthScoringModule),
    forwardRef(() => OperationalCockpitModule),
    TypeOrmModule.forFeature([
      IntelligenceHubEntity,
      InsightEntity,
      CorrelationRuleEntity,
      DecisionRecordEntity,
      ExecutiveBriefingEntity,
      PredictiveScenarioEntity,
      AnomalyAlertEntity,
    ]),
  ],
  controllers: [IntelligenceHubController],
  providers: [
    IntelligenceHubService,
    CrossModuleCorrelationService,
    AiInsightEngineService,
    DecisionSupportService,
    IntelligenceAggregationService,
    AnomalyDetectionCoordinatorService,
    PredictiveScenarioService,
    ExecutiveBriefingService,
  ],
  exports: [
    IntelligenceHubService,
    CrossModuleCorrelationService,
    AiInsightEngineService,
    DecisionSupportService,
    IntelligenceAggregationService,
    AnomalyDetectionCoordinatorService,
    PredictiveScenarioService,
    ExecutiveBriefingService,
  ],
})
export class IntelligenceHubModule {}