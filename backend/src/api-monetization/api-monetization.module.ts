import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ApiMonetizationService } from './api-monetization.service';
import { ApiMonetizationController } from './api-monetization.controller';
import { ApiProduct } from './entities/api-product.entity';
import { ApiPlan } from './entities/api-plan.entity';
import { ApiSubscription } from './entities/api-subscription.entity';
import { ApiKey } from './entities/api-key.entity';
import { UsageRecord } from './entities/usage-record.entity';
import { UsageAggregationRecord } from './entities/usage-aggregation.entity';
import { Invoice } from './entities/invoice.entity';
import { DeveloperPortalConfig } from './entities/developer-portal-config.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([ApiProduct, ApiPlan, ApiSubscription, ApiKey, UsageRecord, UsageAggregationRecord, Invoice, DeveloperPortalConfig, Organization, User]),
    AuditModule,
    ActivityModule,
    DomainEventsModule,
    forwardRef(() => IamModule),
    forwardRef(() => NotificationsModule),
  ],
  controllers: [ApiMonetizationController],
  providers: [ApiMonetizationService],
  exports: [ApiMonetizationService],
})
export class ApiMonetizationModule {}
