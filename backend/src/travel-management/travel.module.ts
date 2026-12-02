import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { User } from '../iam/entities/user.entity';
import {
  TravelRequest,
  TravelBooking,
  TravelPolicy,
  PerDiemRate,
  TravelExpenseClaim,
  TravelExpenseItem,
} from './entities';
import { TravelService } from './travel.service';
import { TravelController } from './travel.controller';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      TravelRequest,
      TravelBooking,
      TravelPolicy,
      PerDiemRate,
      TravelExpenseClaim,
      TravelExpenseItem,
      User,
    ]),
  ],
  controllers: [TravelController],
  providers: [TravelService],
  exports: [TravelService],
})
export class TravelModule {}
