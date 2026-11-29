import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { CouponRedemption } from './entities/coupon-redemption.entity';
import { PromotionCoupon } from './entities/promotion-coupon.entity';
import { PromotionsController } from './promotions.controller';
import { PromotionsService } from './promotions.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([PromotionCoupon, CouponRedemption]),
  ],
  controllers: [PromotionsController],
  providers: [PromotionsService],
  exports: [PromotionsService],
})
export class PromotionsModule {}