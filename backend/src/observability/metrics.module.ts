import { Module } from '@nestjs/common';
import { MetricsController } from './metrics.controller';
import { MetricsInterceptor } from './metrics.interceptor';
import { MetricsService } from './metrics.service';

/**
 * Provides dependency-free Prometheus-compatible metrics at GET /metrics.
 * The MetricsInterceptor is exported so AppModule can register it as a
 * global APP_INTERCEPTOR — do NOT add APP_INTERCEPTOR here as that would
 * register the interceptor twice, doubling every metric count.
 */
@Module({
  controllers: [MetricsController],
  providers: [MetricsService, MetricsInterceptor],
  exports: [MetricsService, MetricsInterceptor],
})
export class MetricsModule {}
