import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { StreamSource } from './entities/streaming-analytics.entity';
import { StreamProcessor } from './entities/streaming-analytics.entity';
import { StreamAlert } from './entities/streaming-analytics.entity';
import { StreamAlertRule } from './entities/streaming-analytics.entity';
import { StreamDashboard } from './entities/streaming-analytics.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { StreamingAnalyticsService } from './services/streaming-analytics.service';
import { StreamingAnalyticsController } from './streaming-analytics.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      StreamSource,
      StreamProcessor,
      StreamAlert,
      StreamAlertRule,
      StreamDashboard,
      Organization,
      User,
    ]),
    EntitlementsModule,
    AiMlModule,
    ScheduleModule,
    EventEmitterModule,
  ],
  controllers: [StreamingAnalyticsController],
  providers: [StreamingAnalyticsService],
  exports: [StreamingAnalyticsService],
})
export class StreamingAnalyticsModule {}