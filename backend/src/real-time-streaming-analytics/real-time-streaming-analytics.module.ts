import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { StreamPipeline, StreamMetric } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { RealTimeStreamingAnalyticsService } from './services/real-time-streaming-analytics.service';
import { RealTimeStreamingAnalyticsController } from './controllers/real-time-streaming-analytics.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StreamPipeline,
      StreamMetric,
      Organization,
      User,
    ]),
  ],
  controllers: [RealTimeStreamingAnalyticsController],
  providers: [RealTimeStreamingAnalyticsService],
  exports: [RealTimeStreamingAnalyticsService],
})
export class RealTimeStreamingAnalyticsModule {}
