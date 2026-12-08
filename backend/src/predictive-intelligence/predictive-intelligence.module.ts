import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiMlPlatformModule } from '../ai-ml-platform/ai-ml-platform.module';
import { PredictiveAnalyticsPlatformModule } from '../predictive-analytics-platform/predictive-analytics-platform.module';
import { AdvancedAnalyticsModule } from '../advanced-analytics/advanced-analytics.module';
import { SpendAnalyticsModule } from '../spend-analytics/spend-analytics.module';
import { SupplierIntelligenceModule } from '../supplier-intelligence/supplier-intelligence.module';
import { CustomerHealthScoringModule } from '../customer-health-scoring/customer-health-scoring.module';
import { InventoryOptimizationModule } from '../inventory-optimization/inventory-optimization.module';
import { SupplyChainControlTowerModule } from '../supply-chain-control-tower/supply-chain-control-tower.module';
import { RiskRadarModule } from '../risk-radar/risk-radar.module';
import { AiProcurementIntelligenceModule } from '../ai-procurement-intelligence/ai-procurement-intelligence.module';
import { ComplianceManagementModule } from '../compliance-management/compliance-management.module';
import { SecuritySiemModule } from '../security-siem/security-siem.module';
import { FinancialAnalyticsModule } from '../financial-analytics/financial-analytics.module';
import { IntelligenceHubModule } from '../intelligence-hub/intelligence-hub.module';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AnomalyAlertEntity } from '../intelligence-hub/entities/anomaly-alert.entity';

import { PredictionModel, ModelPrediction } from './entities';
import { ForecastEntity } from './entities/forecast.entity';
import { PredictiveModelEntity } from './entities/predictive-model.entity';
import { ForecastAccuracyEntity } from './entities/forecast-accuracy.entity';
import { ModelPerformanceEntity } from './entities/model-performance.entity';
import { ScenarioEntity } from './entities/scenario.entity';

import { PredictiveIntelligenceService } from './services/predictive-intelligence.service';
import { DemandForecastingService } from './services/demand-forecasting.service';
import { SupplyForecastingService } from './services/supply-forecasting.service';
import { PriceForecastingService } from './services/price-forecasting.service';
import { RiskForecastingService } from './services/risk-forecasting.service';
import { AnomalyForecastingService } from './services/anomaly-forecasting.service';
import { ScenarioPlanningService } from './services/scenario-planning.service';
import { ForecastAccuracyService } from './services/forecast-accuracy.service';

import { PredictiveIntelligenceController } from './controllers/predictive-intelligence.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PredictionModel,
      ModelPrediction,
      Organization,
      User,
      AnomalyAlertEntity,
      ForecastEntity,
      PredictiveModelEntity,
      ForecastAccuracyEntity,
      ModelPerformanceEntity,
      ScenarioEntity,
    ]),
    forwardRef(() => AiMlPlatformModule),
    forwardRef(() => PredictiveAnalyticsPlatformModule),
    forwardRef(() => AdvancedAnalyticsModule),
    forwardRef(() => SpendAnalyticsModule),
    forwardRef(() => SupplierIntelligenceModule),
    forwardRef(() => CustomerHealthScoringModule),
    forwardRef(() => InventoryOptimizationModule),
    forwardRef(() => SupplyChainControlTowerModule),
    forwardRef(() => RiskRadarModule),
    forwardRef(() => AiProcurementIntelligenceModule),
    forwardRef(() => ComplianceManagementModule),
    forwardRef(() => SecuritySiemModule),
    forwardRef(() => FinancialAnalyticsModule),
    forwardRef(() => IntelligenceHubModule),
  ],
  controllers: [PredictiveIntelligenceController],
  providers: [
    PredictiveIntelligenceService,
    DemandForecastingService,
    SupplyForecastingService,
    PriceForecastingService,
    RiskForecastingService,
    AnomalyForecastingService,
    ScenarioPlanningService,
    ForecastAccuracyService,
  ],
  exports: [
    PredictiveIntelligenceService,
    DemandForecastingService,
    SupplyForecastingService,
    PriceForecastingService,
    RiskForecastingService,
    AnomalyForecastingService,
    ScenarioPlanningService,
    ForecastAccuracyService,
  ],
})
export class PredictiveIntelligenceModule {}
