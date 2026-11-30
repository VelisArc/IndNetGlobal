import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { P2PMatchController } from './p2p-match.controller';
import { P2PMatchService } from './services/p2p-match.service';
import { SupplierInvoice } from './entities/supplier-invoice.entity';
import { P2PMatch } from './entities/p2p-match.entity';
import { P2PPayment } from './entities/p2p-payment.entity';
import { P2PMatchToleranceRule } from './entities/p2p-match-tolerance-rule.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { OrderItem } from '../procurement/entities/order-item.entity';
import { InboundPlan } from '../inbound/entities/inbound.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      SupplierInvoice,
      P2PMatch,
      P2PPayment,
      P2PMatchToleranceRule,
      PurchaseOrder,
      OrderItem,
      InboundPlan,
      Organization,
      User,
    ]),
    AuditModule,
    ActivityModule,
    NotificationsModule,
  ],
  controllers: [P2PMatchController],
  providers: [P2PMatchService],
  exports: [P2PMatchService],
})
export class P2PMatchModule {}
