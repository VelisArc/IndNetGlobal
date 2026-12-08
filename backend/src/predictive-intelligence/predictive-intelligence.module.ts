import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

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
