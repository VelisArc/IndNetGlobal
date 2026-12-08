import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AiCodeGenerationService } from './services/ai-code-generation.service';
import { AiCodeGenerationController } from './controllers/ai-code-generation.controller';

import {
  AiCodeGenerationTask,
  AiCodeGenerationTemplate,
  AiCodeReviewSession,
  AiCodeReviewFinding,
  AiArchitectureAnalysis,
  AiCodeGenerationAnalytics,
} from './entities/ai-code-generation.entity';

import { Organization, User } from '../iam/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiCodeGenerationTask,
      AiCodeGenerationTemplate,
      AiCodeReviewSession,
      AiCodeReviewFinding,
      AiArchitectureAnalysis,
      AiCodeGenerationAnalytics,
      Organization,
      User,
    ]),
    EventEmitterModule.forRoot(),
    NotificationsModule,
    AuthModule,
  ],
  controllers: [AiCodeGenerationController],
  providers: [AiCodeGenerationService],
  exports: [AiCodeGenerationService],
})
export class AiCodeGenerationModule {}