import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Embedding } from './entities/embedding.entity';
import { LLMConversation, LLMMessage } from './entities/llm-conversation.entity';
import { RAGChunk } from './entities/rag-chunk.entity';
import { FineTune } from './entities/fine-tune.entity';
import { AIAgent } from './entities/ai-agent.entity';
import { PromptTemplate } from './entities/prompt-template.entity';
import { ModelEvaluation } from './entities/model-evaluation.entity';
import { KnowledgeBaseEntity, KnowledgeBaseDocumentEntity, KnowledgeBaseChunkEntity } from './entities/knowledge-base/index';
import { AiAgentEntity, AiAgentExecutionEntity, AiAgentStepEntity } from './entities/agent/index';
import {
  EpisodicMemoryEntity,
  MemoryEntryEntity,
  ProceduralMemoryEntity,
  SemanticMemoryEntity,
} from './entities/agent/agent-memory.entity';
import { EmbeddingService } from './services/embedding.service';
import { LLMService } from './services/llm.service';
import { RAGService } from './services/rag/rag.service';
import { RAGService as CollectionRAGService } from './services/rag.service';
import { AgentService } from './services/agents/agent.service';
import { AgentService as LegacyAgentService } from './services/agent.service';
import { FineTuneService } from './services/fine-tune.service';
import { PromptTemplateService } from './services/prompt-template.service';
import { ModelEvaluationService } from './services/model-evaluation.service';
import { NLQService } from './services/nlq/nlq.service';
import { PredictiveAnalyticsService } from './services/predictive/predictive-analytics.service';
import { CostOptimizationService } from './services/cost-optimization/cost-optimization.service';
import { DocumentIntelligenceService } from './services/document-intelligence/document-intelligence.service';
import { WorkflowBuilderService } from './services/workflow-builder/workflow-builder.service';
import { AutoMLService } from './services/automl/automl.service';
import { CausalInferenceService } from './services/causal-inference/causal-inference.service';
import { GraphNeuralNetworkService } from './services/graph-neural-network/graph-neural-network.service';
import { MLOpsService } from './services/mlops/mlops.service';
import { SimulationService } from './services/simulation/simulation.service';
import { AutonomousAgentService } from './services/agents/autonomous-agent.service';
import { MemoryService } from './services/agents/memory.service';
import { PlanningService } from './services/agents/planning.service';
import { ToolRegistryService } from './services/agents/tool-registry.service';
import { AiMlController } from './controllers/ai-ml.controller';
import { DocumentModule } from '../document/document.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { AiMlService } from './ai-ml.service';
import { User } from '../iam/entities/user.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Embedding,
      LLMConversation,
      LLMMessage,
      RAGChunk,
      FineTune,
      AIAgent,
      PromptTemplate,
      ModelEvaluation,
      KnowledgeBaseEntity,
      KnowledgeBaseDocumentEntity,
      KnowledgeBaseChunkEntity,
      AiAgentEntity,
      AiAgentExecutionEntity,
      AiAgentStepEntity,
      MemoryEntryEntity,
      EpisodicMemoryEntity,
      SemanticMemoryEntity,
      ProceduralMemoryEntity,
      User,
    ]),
    DocumentModule,
    EntitlementsModule,
    ProcurementModule,
    InventoryModule,
    CatalogModule,
    ShipmentModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [AiMlController],
  providers: [
    EmbeddingService,
    LLMService,
    RAGService,
    CollectionRAGService,
    AgentService,
    LegacyAgentService,
    FineTuneService,
    PromptTemplateService,
    ModelEvaluationService,
    NLQService,
    PredictiveAnalyticsService,
    CostOptimizationService,
    DocumentIntelligenceService,
    WorkflowBuilderService,
    AutoMLService,
    CausalInferenceService,
    GraphNeuralNetworkService,
    MLOpsService,
    SimulationService,
    AutonomousAgentService,
    MemoryService,
    PlanningService,
    ToolRegistryService,
    AiMlService,
  ],
  exports: [
    EmbeddingService,
    LLMService,
    RAGService,
    AgentService,
    FineTuneService,
    PromptTemplateService,
    ModelEvaluationService,
    NLQService,
    PredictiveAnalyticsService,
    CostOptimizationService,
    DocumentIntelligenceService,
    WorkflowBuilderService,
    AutoMLService,
    CausalInferenceService,
    GraphNeuralNetworkService,
    MLOpsService,
    SimulationService,
    AutonomousAgentService,
    MemoryService,
    AiMlService,
  ],
})
export class AiMlModule {}
