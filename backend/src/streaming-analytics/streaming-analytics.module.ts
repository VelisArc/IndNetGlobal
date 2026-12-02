import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StreamingAnalyticsController } from './streaming-analytics.controller';
import { StreamingAnalyticsService } from './services/streaming-analytics.service';
import { StreamProcessor } from './entities/stream-processor.entity';
import { EventStore } from './entities/event-store.entity';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([StreamProcessor, EventStore]),
    AuditModule,
  ],
  controllers: [StreamingAnalyticsController],
  providers: [StreamingAnalyticsService],
  exports: [StreamingAnalyticsService],
})
export class StreamingAnalyticsModule {}