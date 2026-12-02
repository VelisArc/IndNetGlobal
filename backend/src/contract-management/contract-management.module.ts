import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ClmContract,
  ClmContractVersion,
  ClmContractAmendment,
  ClmContractAlert,
} from './entities/index';
import { ContractManagementController } from './contract-management.controller';
import { ContractManagementService } from './contract-management.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ClmContract,
      ClmContractVersion,
      ClmContractAmendment,
      ClmContractAlert,
    ]),
  ],
  controllers: [ContractManagementController],
  providers: [ContractManagementService],
  exports: [ContractManagementService],
})
export class ContractManagementModule {}
