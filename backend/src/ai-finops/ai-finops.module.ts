import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { AiBudget, AiCostAlert, AiUsageRecord } from './entities';
import { AiFinopsController } from './ai-finops.controller';
import { AiFinopsService } from './ai-finops.service';
import { AiFinopsScheduler } from './ai-finops.scheduler';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([AiUsageRecord, AiBudget, AiCostAlert]),
  ],
  controllers: [AiFinopsController],
  providers: [AiFinopsService, AiFinopsScheduler],
  exports: [AiFinopsService],
})
export class AiFinopsModule {}