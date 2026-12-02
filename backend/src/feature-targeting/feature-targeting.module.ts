import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  FeatureFlag,
  TargetingRule,
  AudienceSegment,
  FlagEvaluation,
} from './entities';
import { FeatureTargetingController } from './feature-targeting.controller';
import { FeatureTargetingService } from './feature-targeting.service';

/** Feature flag targeting, audience segmentation and gradual rollout engine. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      FeatureFlag,
      TargetingRule,
      AudienceSegment,
      FlagEvaluation,
    ]),
  ],
  controllers: [FeatureTargetingController],
  providers: [FeatureTargetingService],
  exports: [FeatureTargetingService],
})
export class FeatureTargetingModule {}
