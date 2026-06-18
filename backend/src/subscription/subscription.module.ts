import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionService } from './subscription.service';
import {
  Subscription,
  Inquiry,
  InquiryReply,
} from './entities/subscription.entity';
import { AuditModule } from '../audit/audit.module';
import { PaymentModule } from '../payment/payment.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { Product } from '../catalog/entities/product.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { User } from '../iam/entities/user.entity';

@Module({
  imports: [
    AuditModule,
    PaymentModule,
    NotificationsModule,
    PublicProfileModule,
    TypeOrmModule.forFeature([
      Subscription,
      Inquiry,
      InquiryReply,
      Product,
      ProductImage,
      User,
    ]),
  ],
  controllers: [SubscriptionController],
  providers: [SubscriptionService],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
