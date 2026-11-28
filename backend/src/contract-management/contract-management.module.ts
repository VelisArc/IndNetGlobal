import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import {
  Contract,
  ContractVersion,
  ContractApproval,
  ContractObligation,
  ContractDocument,
  ContractSignature,
  ContractAmendment,
  ContractMilestone,
  ContractLine,
} from './entities';
import { ContractManagementController } from './contract-management.controller';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { DocumentModule } from '../document/document.module';
import { SrmModule } from '../srm/srm.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { Supplier } from '../srm/entities/supplier.entity';
import { ContractManagementService } from './contract-management.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Contract,
      ContractVersion,
      ContractApproval,
      ContractObligation,
      ContractDocument,
      ContractSignature,
      ContractAmendment,
      ContractMilestone,
      ContractLine,
      Supplier,
    ]),
    ScheduleModule,
    AuditModule,
    NotificationsModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    DocumentModule,
    SrmModule,
    forwardRef(() => AiMlModule),
  ],
  controllers: [ContractManagementController],
  providers: [ContractManagementService],
  exports: [ContractManagementService],
})
export class ContractManagementModule {}
