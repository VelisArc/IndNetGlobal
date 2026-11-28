import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContractEntity } from './entities/contract.entity';
import { ContractTemplateEntity } from './entities/contract-template.entity';
import { ContractClauseEntity } from './entities/contract-clause.entity';
import { ContractWorkflowEntity } from './entities/contract-workflow.entity';
import { ContractObligationEntity } from './entities/contract-obligation.entity';
import { ContractLifecycleService } from './contract-lifecycle.service';
import { ContractLifecycleController } from './contract-lifecycle.controller';
import { ContractAuthoringService } from './services/contract-authoring.service';
import { ContractNegotiationService } from './services/contract-negotiation.service';
import { ContractExecutionService } from './services/contract-execution.service';
import { ContractComplianceService } from './services/contract-compliance.service';
import { ContractAnalyticsService } from './services/contract-analytics.service';
import { DocumentModule } from '../document/document.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { SupplierPortalModule } from '../supplier-portal/supplier-portal.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ContractEntity,
      ContractTemplateEntity,
      ContractClauseEntity,
      ContractWorkflowEntity,
      ContractObligationEntity,
    ]),
    DocumentModule,
    ProcurementModule,
    SupplierPortalModule,
    AiMlModule,
    NotificationsModule,
  ],
  controllers: [ContractLifecycleController],
  providers: [
    ContractLifecycleService,
    ContractAuthoringService,
    ContractNegotiationService,
    ContractExecutionService,
    ContractComplianceService,
    ContractAnalyticsService,
  ],
  exports: [
    ContractLifecycleService,
    ContractAuthoringService,
    ContractNegotiationService,
    ContractExecutionService,
    ContractComplianceService,
    ContractAnalyticsService,
  ],
})
export class ContractLifecycleModule {}