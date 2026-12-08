import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { ExplainabilityController } from './ai-explainability.controller';
import { ExplainabilityService } from './services/explainability.service';
import {
  ModelExplanationEntity,
  BiasAssessmentEntity,
  ModelDriftDetectionEntity,
  ExplanationTemplateEntity,
  CounterfactualExplanationEntity,
  ExplainabilityEntities,
} from './entities/explainability.entity';

import { AuthModule } from '../auth/auth.module';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { ModelEntity } from '../ai-model-registry/entities/model.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityModule } from '../activity/activity.module';
import { AiModelRegistryModule } from '../ai-model-registry/ai-model-registry.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ...ExplainabilityEntities,
      Organization,
      User,
      ModelEntity,
    ]),
    HttpModule.register({
      timeout: 300000,
      maxRedirects: 5,
    }),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    forwardRef(() => AuthModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ActivityModule),
    forwardRef(() => AiModelRegistryModule),
  ],
  controllers: [ExplainabilityController],
  providers: [ExplainabilityService],
  exports: [ExplainabilityService],
})
export class AiExplainabilityModule {}