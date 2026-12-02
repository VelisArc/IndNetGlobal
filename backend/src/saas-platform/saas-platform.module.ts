import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SaaSPlatformService } from './services/saas-platform.service';
import { SaaSPlatformController } from './controllers/saas-platform.controller';
import { SaaSTenant, SaaSSubscription, SaaSPlan, SaaSUsageRecord, SaaSInvoice, SaaSFeatureFlag, SaaSWebhook, SaaSWebhookDelivery, SaaSApiKey } from './entities/saas-tenant.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SaaSTenant,
      SaaSSubscription,
      SaaSPlan,
      SaaSUsageRecord,
      SaaSInvoice,
      SaaSFeatureFlag,
      SaaSWebhook,
      SaaSWebhookDelivery,
      SaaSApiKey,
    ]),
  ],
  controllers: [SaaSPlatformController],
  providers: [SaaSPlatformService],
  exports: [SaaSPlatformService, TypeOrmModule],
})
export class SaasPlatformModule {}