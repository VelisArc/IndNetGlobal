import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { OperationalCockpitService } from './operational-cockpit.service';
import { OperationalCockpitController } from './operational-cockpit.controller';
import { OperationalMetric } from './entities/operational-metric.entity';
import { OperationalSnapshot } from './entities/operational-snapshot.entity';
import { ModuleHealth } from './entities/module-health.entity';
import { AlertRule } from './entities/alert-rule.entity';
import { Alert } from './entities/alert.entity';
import { DashboardWidget } from './entities/dashboard-widget.entity';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      OperationalMetric,
      OperationalSnapshot,
      ModuleHealth,
      AlertRule,
      Alert,
      DashboardWidget,
    ]),
  ],
  controllers: [OperationalCockpitController],
  providers: [OperationalCockpitService],
  exports: [OperationalCockpitService],
})
export class OperationalCockpitModule {}
