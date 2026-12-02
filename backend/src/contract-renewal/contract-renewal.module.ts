import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ContractRenewal,
  ExpiryAlert,
  RenewalQuote,
} from './entities/index';
import { ContractRenewalController } from './contract-renewal.controller';
import { ContractRenewalService } from './contract-renewal.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([ContractRenewal, ExpiryAlert, RenewalQuote]),
  ],
  controllers: [ContractRenewalController],
  providers: [ContractRenewalService],
  exports: [ContractRenewalService],
})
export class ContractRenewalModule {}
