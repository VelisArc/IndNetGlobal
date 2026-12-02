import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SmartContractManagementController } from './smart-contract-management.controller';
import { SmartContractManagementService } from './smart-contract-management.service';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  SmartContract,
  ContractDeployment,
  ContractExecution,
  ContractAudit,
} from './entities';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      SmartContract,
      ContractDeployment,
      ContractExecution,
      ContractAudit,
    ]),
  ],
  controllers: [SmartContractManagementController],
  providers: [SmartContractManagementService],
  exports: [SmartContractManagementService],
})
export class SmartContractManagementModule {}
