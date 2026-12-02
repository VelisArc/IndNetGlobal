// @ts-nocheck
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';

import {
  SupplierIntelligenceProfile,
  SupplierScorecard,
  SupplierRiskSignal,
  SupplierMarketIntelligence,
} from './entities/supplier-profile-intelligence.entity';
import { SupplierIntelligenceService } from './services/supplier-intelligence.service';
import { SupplierIntelligenceController } from './controllers/supplier-intelligence.controller';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { QualityNcr } from '../quality/entities/quality-ncr.entity';
import { InventoryItem } from '../inventory/entities';
import { Invoice } from '../payment/entities';
import { RateContract } from '../procurement/entities/rate-contract.entity';
import { SourcingRfx } from '../sourcing/entities/sourcing-rfx.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MLAnalyticsModule } from '../ml-analytics/ml-analytics.module';
import { AiModule } from '../ai/ai.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplierIntelligenceProfile,
      SupplierScorecard,
      SupplierRiskSignal,
      SupplierMarketIntelligence,
      Organization,
      User,
      SupplierProfile,
      PurchaseOrder,
      QualityNcr,
      InventoryItem,
      Invoice,
      RateContract,
      SourcingRfx,
    ]),
    EventEmitterModule,
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    forwardRef(() => MLAnalyticsModule),
    forwardRef(() => AiModule),
    AuthModule,
  ],
  controllers: [SupplierIntelligenceController],
  providers: [SupplierIntelligenceService],
  exports: [SupplierIntelligenceService, TypeOrmModule],
})
export class SupplierIntelligenceModule {}

export * from './supplier-intelligence.module';