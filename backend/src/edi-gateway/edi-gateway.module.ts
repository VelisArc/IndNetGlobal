import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { EdiGatewayService } from './edi-gateway.service';
import { EdiGatewayController } from './edi-gateway.controller';

import {
  EdiTradingPartner,
  EdiTransaction,
  EdiAcknowledgment,
  EdiMessage,
} from './entities';

import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { TaxInvoice } from '../compliance/entities/tax-invoice.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EdiTradingPartner,
      EdiTransaction,
      EdiAcknowledgment,
      EdiMessage,
      Organization,
      User,
      PurchaseOrder,
      TaxInvoice,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [EdiGatewayController],
  providers: [EdiGatewayService],
  exports: [EdiGatewayService],
})
export class EdiGatewayModule {}
