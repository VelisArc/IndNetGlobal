import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  ApiProductEntity,
  ApiProductVersionEntity,
  ApiDeveloperEntity,
  ApiApplicationEntity,
  ApiKeyEntity,
  ApiSubscriptionEntity,
  ApiUsageRecordEntity,
  ApiInvoiceEntity,
  ApiAnalyticsEntity,
  ApiMarketplaceCategoryEntity,
  ApiReviewEntity,
} from './entities/api-marketplace.entity';

import { ApiMarketplaceService } from './services/api-marketplace.service';
import { ApiMarketplaceController } from './controllers/api-marketplace.controller';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiProductEntity,
      ApiProductVersionEntity,
      ApiDeveloperEntity,
      ApiApplicationEntity,
      ApiKeyEntity,
      ApiSubscriptionEntity,
      ApiUsageRecordEntity,
      ApiInvoiceEntity,
      ApiAnalyticsEntity,
      ApiMarketplaceCategoryEntity,
      ApiReviewEntity,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AiMlModule),
    NotificationsModule,
  ],
  controllers: [ApiMarketplaceController],
  providers: [ApiMarketplaceService],
  exports: [ApiMarketplaceService],
})
export class ApiMarketplaceModule {}
