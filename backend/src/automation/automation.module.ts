import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AutomationService } from './automation.service';
import { AutomationController } from './automation.controller';
import { WorkflowEngineService } from './services/workflow-engine.service';
import { TriggerService } from './services/trigger.service';
import { ActionService } from './services/action.service';
import { ConditionService } from './services/condition.service';
import { VariableService } from './services/variable.service';
import { AutomationSchedulerService } from './services/automation-scheduler.service';
import { AutomationExecutionService } from './services/automation-execution.service';
import { AutomationEntity } from './entities/automation.entity';
import { AutomationStepEntity } from './entities/automation-step.entity';
import { AutomationTriggerEntity } from './entities/automation-trigger.entity';
import { AutomationVariableEntity } from './entities/automation-variable.entity';
import { AutomationExecutionEntity } from './entities/automation-execution.entity';
import { AutomationLogEntity } from './entities/automation-log.entity';
import { AutomationTemplateEntity } from './entities/automation-template.entity';
import { AutomationWebhookEntity } from './entities/automation-webhook.entity';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { PaymentModule } from '../payment/payment.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiAssistantModule } from '../ai-assistant/ai-assistant.module';
import { AuditModule } from '../audit/audit.module';
import { Quote } from '../procurement/entities/quote.entity';
import { QuoteRequest } from '../procurement/entities/quote-request.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Approval } from '../procurement/entities/approval.entity';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { Shipment } from '../shipment/entities/shipment.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AutomationEntity,
      AutomationStepEntity,
      AutomationTriggerEntity,
      AutomationVariableEntity,
      AutomationExecutionEntity,
      AutomationLogEntity,
      AutomationTemplateEntity,
      AutomationWebhookEntity,
      Quote,
      QuoteRequest,
      PurchaseOrder,
      Approval,
      InventoryItem,
      Warehouse,
      Shipment,
      SupplierProfile,
      Organization,
      User,
    ]),
    ProcurementModule,
    InventoryModule,
    ShipmentModule,
    PaymentModule,
    NotificationsModule,
    AiAssistantModule,
    AuditModule,
  ],
  controllers: [AutomationController],
  providers: [
    AutomationService,
    WorkflowEngineService,
    TriggerService,
    ActionService,
    ConditionService,
    VariableService,
    AutomationSchedulerService,
    AutomationExecutionService,
  ],
  exports: [
    AutomationService,
    WorkflowEngineService,
    TriggerService,
    ActionService,
    ConditionService,
    VariableService,
    AutomationSchedulerService,
    AutomationExecutionService,
  ],
})
export class AutomationModule {}
