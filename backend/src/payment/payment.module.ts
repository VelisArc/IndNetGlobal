import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentController } from './payment.controller';
import { PaymentGatewayController } from './payment-gateway.controller';
import { PaymentService } from './payment.service';
import { PaymentGatewayService } from './payment-gateway.service';
import { GatewayRefund } from './entities/gateway-refund.entity';
import { GatewayRefundReview } from './entities/gateway-refund-review.entity';
import {
  Invoice,
  PaymentTransaction,
  PaymentTerm,
  GatewayOrderEntity,
  CurrencyExchangeRate,
  RecurringInvoiceSchedule,
  DunningLog,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [
    AuditModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      Invoice,
      PaymentTransaction,
      PaymentTerm,
      Organization,
      User,
      GatewayOrderEntity,
      GatewayRefund,
      GatewayRefundReview,
      CurrencyExchangeRate,
      RecurringInvoiceSchedule,
      DunningLog,
    ]),
  ],
  controllers: [PaymentController, PaymentGatewayController],
  providers: [PaymentService, PaymentGatewayService],
  exports: [PaymentService, PaymentGatewayService],
})
export class PaymentModule {}
