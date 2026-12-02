import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  ClmContract,
  ClmContractVersion,
  ClmContractParty,
  ClmContractClause,
  ClmClauseTemplate,
  ClmContractObligation,
  ClmContractMilestone,
  ClmContractApproval,
  ClmContractAmendment,
  ClmContractRenewal,
  ClmContractEvent,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { UtilsModule } from '../utils/utils.module';
import { DocumentModule } from '../document/document.module';
import { WorkflowEngineModule } from '../workflow-engine/workflow-engine.module';
import { AiModule } from '../ai/ai.module';
import { EsignatureModule } from '../esignature/esignature.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ClmContract,
      ClmContractVersion,
      ClmContractParty,
      ClmContractClause,
      ClmClauseTemplate,
      ClmContractObligation,
      ClmContractMilestone,
      ClmContractApproval,
      ClmContractAmendment,
      ClmContractRenewal,
      ClmContractEvent,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => IamModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => UtilsModule),
    forwardRef(() => DocumentModule),
    forwardRef(() => WorkflowEngineModule),
    forwardRef(() => AiModule),
    forwardRef(() => EsignatureModule),
  ],
  controllers: [],
  providers: [],
  exports: [],
})
export class AdvancedClmModule {}