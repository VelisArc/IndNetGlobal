import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RealtimeAnalyticsController } from './realtime-analytics.controller';
import { RealtimeAnalyticsService } from './realtime-analytics.service';
import { StreamProcessingService } from './services/stream-processing.service';
import { ComplexEventProcessingService } from './services/complex-event-processing.service';
import { RealtimeDashboardService } from './services/realtime-dashboard.service';
import { AlertingService } from './services/alerting.service';
import { AnomalyDetectionService } from './services/anomaly-detection.service';
import { RealtimeAnalyticsScheduler } from './realtime-analytics.scheduler';
import { StreamEntity } from './entities/stream.entity';
import { EventPattern } from './entities/event-pattern.entity';
import { RealtimeMetric } from './entities/realtime-metric.entity';
import { RealtimeAlert } from './entities/realtime-alert.entity';
import { DashboardWidget } from './entities/dashboard-widget.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StreamEntity,
      EventPattern,
      RealtimeMetric,
      RealtimeAlert,
      DashboardWidget,
    ]),
  ],
  controllers: [RealtimeAnalyticsController],
  providers: [
    RealtimeAnalyticsService,
    StreamProcessingService,
    ComplexEventProcessingService,
    RealtimeDashboardService,
    AlertingService,
    AnomalyDetectionService,
    RealtimeAnalyticsScheduler,
  ],
  exports: [
    RealtimeAnalyticsService,
    StreamProcessingService,
    ComplexEventProcessingService,
    RealtimeDashboardService,
    AlertingService,
    AnomalyDetectionService,
  ],
})
export class RealtimeAnalyticsModule {}