import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { B2bCommerceCheckoutController } from './b2b-commerce-checkout.controller';
import { B2bCommerceCheckoutService } from './b2b-commerce-checkout.service';
import { ShoppingCart, CartLine, Checkout, CheckoutLine } from './entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WebhooksModule } from '../webhooks/webhooks.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([ShoppingCart, CartLine, Checkout, CheckoutLine]),
    AuditModule,
    NotificationsModule,
    WebhooksModule,
  ],
  controllers: [B2bCommerceCheckoutController],
  providers: [B2bCommerceCheckoutService],
  exports: [B2bCommerceCheckoutService],
})
export class B2bCommerceCheckoutModule {}