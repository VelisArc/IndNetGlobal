import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { Session } from '../auth/entities/session.entity';
import { PasswordReset } from '../auth/entities/password-reset.entity';
import { EmailVerification } from '../auth/entities/email-verification.entity';
import { NotificationDeliveryLog } from '../notifications/entities/notification-delivery-log.entity';
import { PaymentModule } from '../payment/payment.module';
import { RetentionService } from './retention.service';
import { RecurringInvoiceService } from './recurring-invoice.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      Session,
      PasswordReset,
      EmailVerification,
      NotificationDeliveryLog,
    ]),
    PaymentModule,
  ],
  providers: [RetentionService, RecurringInvoiceService],
  exports: [RetentionService, RecurringInvoiceService],
})
export class MaintenanceModule {}
