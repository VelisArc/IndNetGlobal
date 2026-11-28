import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiAssistantService } from './ai-assistant.service';
import { AiAssistantController } from './ai-assistant.controller';
import { QuoteParsingService } from './services/quote-parsing.service';
import { SupplierMatchingService } from './services/supplier-matching.service';
import { BomAnalysisService } from './services/bom-analysis.service';
import { WorkflowGenerationService } from './services/workflow-generation.service';
import { FraudDetectionService } from './services/fraud-detection.service';
import { PredictiveAnalyticsService } from './services/predictive-analytics.service';
import { NegotiationService } from './services/negotiation.service';
import { DocumentProcessingService } from './services/document-processing.service';
import { LlmIntegrationService } from './services/llm-integration.service';
import { AiAssistantOrchestrator } from './services/ai-assistant-orchestrator.service';
import { AiAssistantEntity } from './entities/ai-assistant.entity';
import { AiConversationEntity } from './entities/ai-conversation.entity';
import { AiMessageEntity } from './entities/ai-message.entity';
import { AiInsightEntity } from './entities/ai-insight.entity';
import { AiWorkflowEntity } from './entities/ai-workflow.entity';
import { AiWorkflowStepEntity } from './entities/ai-workflow-step.entity';
import { AiModelConfigEntity } from './entities/ai-model-config.entity';
import { ProcurementModule } from '../procurement/procurement.module';
import { CatalogModule } from '../catalog/catalog.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteLineItem } from '../procurement/entities/quote-line-item.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { BlueprintItem } from '../procurement/entities/blueprint-item.entity';
import { SupplierProductMatch } from '../procurement/entities/supplier-product-match.entity';
import { Invoice } from '../financial/entities/invoice.entity';
import { Payment } from '../financial/entities/payment.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Category } from '../catalog/entities/category.entity';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { Shipment } from '../shipment/entities/shipment.entity';
import { Document, DocumentVersion } from '../document/entities';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiAssistantEntity,
      AiConversationEntity,
      AiMessageEntity,
      AiInsightEntity,
      AiWorkflowEntity,
      AiWorkflowStepEntity,
      AiModelConfigEntity,
      Quote,
      QuoteLineItem,
      QuoteRequest,
      PurchaseOrder,
      Blueprint,
      BlueprintItem,
      SupplierProductMatch,
      Invoice,
      Payment,
      SupplierProfile,
      Organization,
      User,
      Product,
      Category,
      InventoryItem,
      Warehouse,
      Shipment,
      Document,
      DocumentVersion,
    ]),
    ProcurementModule,
    CatalogModule,
    InventoryModule,
    ShipmentModule,
    AnalyticsModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [AiAssistantController],
  providers: [
    AiAssistantService,
    QuoteParsingService,
    SupplierMatchingService,
    BomAnalysisService,
    WorkflowGenerationService,
    FraudDetectionService,
    PredictiveAnalyticsService,
    NegotiationService,
    DocumentProcessingService,
    LlmIntegrationService,
    AiAssistantOrchestrator,
  ],
  exports: [
    AiAssistantService,
    QuoteParsingService,
    SupplierMatchingService,
    BomAnalysisService,
    WorkflowGenerationService,
    FraudDetectionService,
    PredictiveAnalyticsService,
    NegotiationService,
    DocumentProcessingService,
    LlmIntegrationService,
    AiAssistantOrchestrator,
  ],
})
export class AiAssistantModule {}
