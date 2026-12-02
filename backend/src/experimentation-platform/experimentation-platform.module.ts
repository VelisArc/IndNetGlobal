import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExperimentationPlatformService } from './experimentation-platform.service';
import { ExperimentationPlatformController } from './experimentation-platform.controller';
import { ExperimentationPlatformScheduler } from './experimentation-platform.scheduler';
import {
  ExperimentEntity,
  ExperimentVariantEntity,
  ExperimentAssignmentEntity,
  ExperimentEventEntity,
  ExperimentSegmentEntity,
  ExperimentGoalEntity,
  ExperimentAnalyticsEntity,
} from './entities/experimentation.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExperimentEntity,
      ExperimentVariantEntity,
      ExperimentAssignmentEntity,
      ExperimentEventEntity,
      ExperimentSegmentEntity,
      ExperimentGoalEntity,
      ExperimentAnalyticsEntity,
    ]),
  ],
  controllers: [ExperimentationPlatformController],
  providers: [
    ExperimentationPlatformService,
    ExperimentationPlatformScheduler,
  ],
  exports: [
    ExperimentationPlatformService,
  ],
})
export class ExperimentationPlatformModule {}