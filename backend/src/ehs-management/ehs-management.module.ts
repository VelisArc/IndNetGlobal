import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  EhsIncident,
  EhsInspection,
  EhsFinding,
  EhsTraining,
} from './entities';
import { EhsManagementController } from './ehs-management.controller';
import { EhsManagementService } from './ehs-management.service';
import { WebhooksModule } from '../webhooks/webhooks.module';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([EhsIncident, EhsInspection, EhsFinding, EhsTraining]),
  ],
  controllers: [EhsManagementController],
  providers: [EhsManagementService],
  exports: [EhsManagementService],
})
export class EhsManagementModule {}
