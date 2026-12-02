import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { MarketplaceAdvancedService } from './marketplace-advanced.service';
import { MarketplaceAdvancedController } from './marketplace-advanced.controller';

import {
  Auction,
  AuctionBid,
  GroupBuy,
  GroupBuyParticipant,
  DynamicPricingRule,
  PriceQuote,
  MarketplacePromotion,
} from './entities';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiIntelligenceModule } from '../ai-intelligence/ai-intelligence.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Auction,
      AuctionBid,
      GroupBuy,
      GroupBuyParticipant,
      DynamicPricingRule,
      PriceQuote,
      MarketplacePromotion,
      Organization,
      User,
      Product,
      SupplierProfile,
    ]),
    ScheduleModule.forRoot(),
    AuditModule,
    NotificationsModule,
    AiIntelligenceModule,
  ],
  controllers: [MarketplaceAdvancedController],
  providers: [MarketplaceAdvancedService],
  exports: [MarketplaceAdvancedService],
})
export class MarketplaceAdvancedModule {}