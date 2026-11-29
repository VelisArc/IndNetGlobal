import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { Asset } from './entities/asset.entity';
import { MaintenancePlan } from './entities/maintenance-plan.entity';
import { MaintenanceWorkOrder } from './entities/maintenance-order.entity';
import { DowntimeLog } from './entities/downtime-log.entity';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([Asset, MaintenancePlan, MaintenanceWorkOrder, DowntimeLog]),
  ],
  controllers: [AssetsController],
  providers: [AssetsService],
  exports: [AssetsService],
})
export class AssetsModule {}