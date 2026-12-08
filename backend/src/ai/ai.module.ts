import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiService } from './ai.service';
import { AiSupplierMatchingService } from './services/ai-supplier-matching.service';
import { AiDocumentIntelligenceService } from './services/ai-document-intelligence.service';
import { AiProcurementIntelligenceService } from './services/ai-procurement-intelligence.service';
import { AiRiskIntelligenceService } from './services/ai-risk-intelligence.service';
import { AiProcessMiningService } from './services/ai-process-mining.service';
import { AiPerformanceIntelligenceService } from './services/ai-performance-intelligence.service';
import { AiController } from './ai.controller';
import { AiSupplierMatchingController } from './controllers/ai-supplier-matching.controller';
import { AiProcessMiningController } from './controllers/ai-process-mining.controller';
import { AiEmbeddingService } from './services/ai-embedding.service';
import { AiRagService } from './services/ai-rag.service';
import { AiToolService } from './services/ai-tool.service';
import { AiDocumentService } from './services/ai-document.service';
import { AiClassificationService } from './services/ai-classification.service';
import { AiConversationService } from './services/ai-conversation.service';
import { AiModerationService } from './services/ai-moderation.service';
import { AiTokenService } from './services/ai-token.service';
import { AiBatchProcessService } from './ai-batch-process.service';
import { AiBatchProcessController } from './ai-batch-process.controller';
import { AiDocument } from './entities/ai-document.entity';
import { AiDocumentChunk } from './entities/ai-document-chunk.entity';
import { AiConversation } from './entities/ai-conversation.entity';
import { AiMessage } from './entities/ai-message.entity';
import { AiToolCall } from './entities/ai-tool-call.entity';
import { AiClassification } from './entities/ai-classification.entity';
import { AiUsage } from './entities/ai-usage.entity';
import { AiBatchJob } from './entities/ai-batch-job.entity';
import { AiEntity } from './entities/ai-entity.entity';
import { AiSentiment } from './entities/ai-sentiment.entity';
import { AiRisk } from './entities/ai-risk.entity';
import { AiOpportunity } from './entities/ai-opportunity.entity';
import { AiProcessMiningEvent } from './entities/ai-process-mining-event.entity';
import { AiProcessMiningPattern } from './entities/ai-process-mining-pattern.entity';
import { AiProcessMiningInsight } from './entities/ai-process-mining-insight.entity';
import { AiProcurementInsight } from './entities/ai-procurement-insight.entity';
import { AiCategoryTaxonomy } from './entities/ai-category-taxonomy.entity';
import { AiPerformanceMetric } from './entities/ai-performance-metric.entity';
import { AiPerformanceAnomaly } from './entities/ai-performance-anomaly.entity';
import { AiPerformanceForecast } from './entities/ai-performance-forecast.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierRiskConfig } from '../risk/entities/supplier-risk-config.entity';
import { WorkflowExecution } from '../workflow-engine/entities/workflow-execution.entity';
import { OperationTask } from '../operations/entities/operation-task.entity';
import { AuditModule } from '../audit/audit.module';
import { DocumentModule } from '../document/document.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module';
import { OperationsModule } from '../operations/operations.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiDocument,
      AiDocumentChunk,
      AiConversation,
      AiMessage,
      AiToolCall,
      AiClassification,
      AiUsage,
      AiBatchJob,
      AiEntity,
      AiSentiment,
      AiRisk,
      AiOpportunity,
      AiProcessMiningEvent,
      AiProcessMiningPattern,
      AiProcessMiningInsight,
      AiProcurementInsight,
      AiCategoryTaxonomy,
      AiPerformanceMetric,
      AiPerformanceAnomaly,
      AiPerformanceForecast,
      SupplierProfile,
      Product,
      SupplierRiskConfig,
      WorkflowExecution,
      OperationTask,
    ]),
    AuditModule,
    DocumentModule,
    NotificationsModule,
    WorkflowEngineModule,
    OperationsModule,
  ],
  providers: [
    AiService,
    AiEmbeddingService,
    AiRagService,
    AiToolService,
    AiDocumentService,
    AiClassificationService,
    AiConversationService,
    AiModerationService,
    AiTokenService,
    AiSupplierMatchingService,
    AiDocumentIntelligenceService,
    AiBatchProcessService,
    AiProcurementIntelligenceService,
    AiRiskIntelligenceService,
    AiProcessMiningService,
    AiPerformanceIntelligenceService,
  ],
  controllers: [AiController, AiSupplierMatchingController, AiBatchProcessController, AiProcessMiningController],
  exports: [
    AiService,
    AiRagService,
    AiToolService,
    AiDocumentService,
    AiClassificationService,
    AiConversationService,
    AiTokenService,
    AiSupplierMatchingService,
    AiDocumentIntelligenceService,
    AiBatchProcessService,
    AiProcurementIntelligenceService,
    AiRiskIntelligenceService,
    AiProcessMiningService,
    AiPerformanceIntelligenceService,
  ],
})
export class AiModule {}
