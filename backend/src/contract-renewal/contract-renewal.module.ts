import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { DecisionRegisterModule } from '../decision-register/decision-register.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ContractRenewalController } from './contract-renewal.controller';
import { ContractRenewalScheduler } from './contract-renewal.scheduler';
import { ContractRenewalService } from './contract-renewal.service';
import {
  ContractRenewal,
  ExpiryAlert,
  RenewalQuote,
} from './entities/index';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuditModule,
    WebhooksModule,
    NotificationsModule,
    DecisionRegisterModule,
    TypeOrmModule.forFeature([ContractRenewal, ExpiryAlert, RenewalQuote]),
  ],
  controllers: [ContractRenewalController],
  providers: [ContractRenewalService, ContractRenewalScheduler],
  exports: [ContractRenewalService],
})
export class ContractRenewalModule {}
