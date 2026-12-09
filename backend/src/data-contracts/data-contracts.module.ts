import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { DecisionRegisterModule } from '../decision-register/decision-register.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  ContractSubscription,
  ContractViolation,
  DataContract,
  DataContractVersion,
} from './entities';
import { DataContractsController } from './data-contracts.controller';
import { DataContractsScheduler } from './data-contracts.scheduler';
import { DataContractsService } from './data-contracts.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    DecisionRegisterModule,
    TypeOrmModule.forFeature([
      DataContract,
      DataContractVersion,
      ContractSubscription,
      ContractViolation,
    ]),
  ],
  controllers: [DataContractsController],
  providers: [DataContractsService, DataContractsScheduler],
  exports: [DataContractsService],
})
export class DataContractsModule {}
