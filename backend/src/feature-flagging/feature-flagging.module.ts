import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FeatureFlaggingService } from './feature-flagging.service';
import { FeatureFlaggingController } from './feature-flagging.controller';
import { FeatureFlaggingScheduler } from './feature-flagging.scheduler';
import {
  FeatureFlagEntity,
  FeatureFlagVariantEntity,
  FeatureFlagRuleEntity,
  FeatureFlagEvaluationEntity,
  FeatureFlagSegmentEntity,
  FeatureFlagAuditEntity,
  FeatureFlagEnvironmentEntity,
} from './entities/feature-flagging.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      FeatureFlagEntity,
      FeatureFlagVariantEntity,
      FeatureFlagRuleEntity,
      FeatureFlagEvaluationEntity,
      FeatureFlagSegmentEntity,
      FeatureFlagAuditEntity,
      FeatureFlagEnvironmentEntity,
    ]),
  ],
  controllers: [FeatureFlaggingController],
  providers: [
    FeatureFlaggingService,
    FeatureFlaggingScheduler,
  ],
  exports: [
    FeatureFlaggingService,
  ],
})
export class FeatureFlaggingModule {}