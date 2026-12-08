import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { CrossModuleIntelligenceEngineService } from './cross-module-intelligence-engine.service';
import { CrossModuleIntelligenceEngineController } from './cross-module-intelligence-engine.controller';
import { IntelligenceAggregationService } from './services/intelligence-aggregation.service';
import { PredictiveInsightService } from './services/predictive-insight.service';
import { AnomalyDetectionEngine } from './services/anomaly-detection.engine';
import { CorrelationAnalysisService } from './services/correlation-analysis.service';
import { RealTimeInsightStreamService } from './services/real-time-insight-stream.service';
import { MLModelOrchestrator } from './services/ml-model-orchestrator.service';
import { FeatureStoreIntegrationService } from './services/feature-store-integration.service';
import { IntelligenceCacheService } from './services/intelligence-cache.service';
import { CrossModuleEntityResolver } from './services/cross-module-entity-resolver.service';
import { IntelligenceEventProcessor } from './processors/intelligence-event.processor';
import { InsightGenerationProcessor } from './processors/insight-generation.processor';
import { ModelTrainingProcessor } from './processors/model-training.processor';
import { CrossModuleIntelligence } from './entities/cross-module-intelligence.entity';
import { PredictiveInsight } from './entities/predictive-insight.entity';
import { AnomalyEvent } from './entities/anomaly-event.entity';
import { CorrelationRule } from './entities/correlation-rule.entity';
import { IntelligenceSubscription } from './entities/intelligence-subscription.entity';
import { MLModelRegistry } from './entities/ml-model-registry.entity';
import { FeatureVector } from './entities/feature-vector.entity';
import { IntelligenceAuditLog } from './entities/intelligence-audit-log.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      CrossModuleIntelligence,
      PredictiveInsight,
      AnomalyEvent,
      CorrelationRule,
      IntelligenceSubscription,
      MLModelRegistry,
      FeatureVector,
      IntelligenceAuditLog,
    ]),
    BullModule.registerQueue(
      { name: 'intelligence-processing' },
      { name: 'insight-generation' },
      { name: 'model-training' },
      { name: 'anomaly-detection' },
      { name: 'correlation-analysis' },
      { name: 'feature-computation' },
      { name: 'real-time-streaming' },
    ),
  ],
  providers: [
    CrossModuleIntelligenceEngineService,
    IntelligenceAggregationService,
    PredictiveInsightService,
    AnomalyDetectionEngine,
    CorrelationAnalysisService,
    RealTimeInsightStreamService,
    MLModelOrchestrator,
    FeatureStoreIntegrationService,
    IntelligenceCacheService,
    CrossModuleEntityResolver,
    IntelligenceEventProcessor,
    InsightGenerationProcessor,
    ModelTrainingProcessor,
  ],
  controllers: [CrossModuleIntelligenceEngineController],
  exports: [
    CrossModuleIntelligenceEngineService,
    IntelligenceAggregationService,
    PredictiveInsightService,
    AnomalyDetectionEngine,
    CorrelationAnalysisService,
    RealTimeInsightStreamService,
    MLModelOrchestrator,
    FeatureStoreIntegrationService,
    IntelligenceCacheService,
    CrossModuleEntityResolver,
  ],
})
export class CrossModuleIntelligenceEngineModule {}