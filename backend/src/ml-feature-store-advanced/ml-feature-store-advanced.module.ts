import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { FeatureStoreService } from './services/feature-store.service';
import { FeatureStoreController } from './controllers/feature-store.controller';

import {
  FeatureStoreEntity,
  FeatureEntity,
  FeatureSetEntity,
  FeatureViewEntity,
  FeatureValueEntity,
  FeatureTransformationEntity,
  TransformationExecutionEntity,
} from './entities';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiMlPlatformModule } from '../ai-ml-platform/ai-ml-platform.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      FeatureStoreEntity,
      FeatureEntity,
      FeatureSetEntity,
      FeatureViewEntity,
      FeatureValueEntity,
      FeatureTransformationEntity,
      TransformationExecutionEntity,
    ]),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
    AiMlPlatformModule,
  ],
  controllers: [FeatureStoreController],
  providers: [FeatureStoreService],
  exports: [
    FeatureStoreService,
    TypeOrmModule,
  ],
})
export class MlFeatureStoreAdvancedModule {}