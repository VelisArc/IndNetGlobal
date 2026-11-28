import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import {
  Project,
  Environment,
  Pipeline,
  Build,
  Deployment,
  Artifact,
  FeatureFlag,
  Secret,
  Service,
} from './entities/developer-platform.entity';
import {
  APIGateway,
  APIRoute,
  APIConsumer,
  APIProduct,
  APISubscription,
  APISDK,
  APIWebhook,
  APIWebhookDelivery,
} from './entities/api-gateway.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { DeveloperApiKey } from './entities/api-key.entity';
import { DeveloperApplication } from './entities/application.entity';
import {
  ApiProduct as DeveloperApiProduct,
  ApiVersion,
  ApiSubscription,
  ApiKey as DeveloperProductApiKey,
  ApiDocumentation,
  ApiReview,
  ApiChangelog,
} from './entities/api-product.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { DeveloperPlatformService } from './services/developer-platform.service';
import { ApiProductService } from './services/api-product.service';
import { APIGatewayService } from './services/api-gateway.service';
import { DeveloperPlatformController } from './controllers/developer-platform.controller';
import { ApiProductController } from './controllers/api-product.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Project,
      Environment,
      Pipeline,
      Build,
      Deployment,
      Artifact,
      FeatureFlag,
      Secret,
      Service,
      APIGateway,
      APIRoute,
      APIConsumer,
      APIProduct,
      APISubscription,
      APISDK,
      APIWebhook,
      APIWebhookDelivery,
      Organization,
      User,
      DeveloperApiKey,
      DeveloperApplication,
      DeveloperApiProduct,
      ApiVersion,
      ApiSubscription,
      DeveloperProductApiKey,
      ApiDocumentation,
      ApiReview,
      ApiChangelog,
    ]),
    AuditModule,
    NotificationsModule,
    EntitlementsModule,
    AiMlModule,
    ScheduleModule,
    EventEmitterModule,
  ],
  controllers: [DeveloperPlatformController, ApiProductController],
  providers: [DeveloperPlatformService, ApiProductService, APIGatewayService],
  exports: [DeveloperPlatformService, ApiProductService, APIGatewayService],
})
export class DeveloperPlatformModule {}
