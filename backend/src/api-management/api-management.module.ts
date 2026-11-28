import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiProduct } from './entities/api-product.entity';
import { ApiSubscription } from './entities/api-subscription.entity';
import { ApiKey } from './entities/api-key.entity';
import { ApiUsage } from './entities/api-usage.entity';
import { ApiDocumentation } from './entities/api-documentation.entity';
import { ApiGateway } from './entities/api-gateway.entity';
import { ApiPolicy } from './entities/api-policy.entity';
import { ApiAnalytics } from './entities/api-analytics.entity';
import { ApiManagementService } from './services/api-management.service';
import { ApiGatewayService } from './services/api-gateway.service';
import { ApiSubscriptionService } from './services/api-subscription.service';
import { ApiAnalyticsService } from './services/api-analytics.service';
import { ApiManagementController } from './controllers/api-management.controller';
import { IamModule } from '../iam/iam.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiProduct,
      ApiSubscription,
      ApiKey,
      ApiUsage,
      ApiDocumentation,
      ApiGateway,
      ApiPolicy,
      ApiAnalytics,
    ]),
    IamModule,
    AuditModule,
    NotificationsModule,
  ],
  controllers: [ApiManagementController],
  providers: [
    ApiManagementService,
    ApiGatewayService,
    ApiSubscriptionService,
    ApiAnalyticsService,
  ],
  exports: [
    ApiManagementService,
    ApiGatewayService,
    ApiSubscriptionService,
    ApiAnalyticsService,
  ],
})
export class ApiManagementModule {}
