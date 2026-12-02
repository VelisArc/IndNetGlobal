import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { QualityNcr } from '../quality/entities/quality-ncr.entity';
import { SourcingBid } from '../sourcing/entities/sourcing-bid.entity';
import { SourcingRfx } from '../sourcing/entities/sourcing-rfx.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { OperationsModule } from '../operations/operations.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { AutomationController } from './automation.controller';
import { AutomationService } from './automation.service';
import { WorkflowBuilderService } from './services/workflow-builder.service';
import { WorkflowBuilderController } from './controllers/workflow-builder.controller';
import { AutomationRule } from './entities/automation-rule.entity';
import { AutomationRun } from './entities/automation-run.entity';

/**
 * Workspace automation engine.
 *
 * Consumes domain events from `DomainEventsService` (fed by
 * `WebhooksService.dispatchEvent`) plus time-based scheduled checks, evaluates
 * user-configured rules and executes bounded actions through the existing
 * notification, operations and webhook services. No business rule is hardcoded:
 * everything runs through the rule DSL in `automation-conditions.util.ts`.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      AutomationRule,
      AutomationRun,
      User,
      PurchaseOrder,
      QualityNcr,
      SourcingRfx,
      SourcingBid,
    ]),
    NotificationsModule,
    OperationsModule,
    WebhooksModule,
  ],
  controllers: [AutomationController, WorkflowBuilderController],
  providers: [AutomationService, WorkflowBuilderService],
  exports: [AutomationService],
})
export class AutomationModule {}