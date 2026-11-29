import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { RegulatoryObligation } from './entities/regulatory-obligation.entity';
import { RegulatoryDocument } from './entities/regulatory-document.entity';
import { RegulatoryController } from './regulatory.controller';
import { RegulatoryService } from './regulatory.service';
import { RegulatoryReminderService } from './regulatory-reminder.service';

@Module({
  imports: [
    AuditModule,
    OperationsModule,
    WebhooksModule,
    TypeOrmModule.forFeature([RegulatoryObligation, RegulatoryDocument]),
  ],
  controllers: [RegulatoryController],
  providers: [RegulatoryService, RegulatoryReminderService],
  exports: [RegulatoryService],
})
export class RegulatoryModule {}