import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionService } from './subscription.service';
import {
  Subscription,
  Inquiry,
  InquiryReply,
} from './entities/subscription.entity';
import { SubscriptionPlan } from './entities/subscription-plan.entity';
import { RazorpayWebhookEvent } from './entities/razorpay-webhook-event.entity';
import { SubscriptionPayment } from './entities/subscription-payment.entity';
import { AuditModule } from '../audit/audit.module';
import { PaymentModule } from '../payment/payment.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { Product } from '../catalog/entities/product.entity';
import { ProductImage } from '../catalog/entities/product-image.entity';
import { Document } from '../document/entities';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { ProfileCompleteGuard } from '../auth/guards/profile-complete.guard';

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
      SubscriptionPlan,
      RazorpayWebhookEvent,
      SubscriptionPayment,
      Product,
      ProductImage,
      Document,
      User,
      Organization,
    ]),
  ],
  controllers: [SubscriptionController],
  providers: [SubscriptionService, ProfileCompleteGuard],
  exports: [SubscriptionService],
})
export class SubscriptionModule {}
