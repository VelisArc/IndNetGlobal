import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import {
  QualityDashboard,
  DashboardWidget,
  AdvancedQualityAlert,
} from './entities';
import { QualityOperationsCenterService } from './quality-operations-center.service';
import { QualityOperationsCenterController } from './quality-operations-center.controller';

@Module({
  imports: [
    AuditModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      QualityDashboard,
      DashboardWidget,
      AdvancedQualityAlert,
    ]),
  ],
  controllers: [QualityOperationsCenterController],
  providers: [QualityOperationsCenterService],
  exports: [QualityOperationsCenterService, TypeOrmModule],
})
export class QualityOperationsCenterModule {}