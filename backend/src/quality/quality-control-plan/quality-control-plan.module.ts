import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../../audit/audit.module';
import { NotificationsModule } from '../../notifications/notifications.module';
import { QualityControlPlan } from './quality-control-plan.entity';
import { QualityControlPlanService } from './quality-control-plan.service';
import { QualityControlPlanController } from './quality-control-plan.controller';

@Module({
  imports: [
    AuditModule,
    NotificationsModule,
    TypeOrmModule.forFeature([QualityControlPlan]),
  ],
  controllers: [QualityControlPlanController],
  providers: [QualityControlPlanService],
  exports: [QualityControlPlanService, TypeOrmModule],
})
export class QualityControlPlanModule {}