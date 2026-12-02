import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import {
  DiscountOffer,
  DiscountPayment,
  DiscountProgram,
  SupplierDiscountProfile,
} from './entities/dynamic-discounting.entity';
import { DynamicDiscountingController } from './dynamic-discounting.controller';
import { DynamicDiscountingService } from './dynamic-discounting.service';

/**
 * Dynamic discounting: budget-aware early-payment offers computed from
 * invoice due dates, supplier accept/decline workflow, payment capture,
 * supplier participation statistics and cash forecasting.
 */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      DiscountProgram,
      DiscountOffer,
      DiscountPayment,
      SupplierDiscountProfile,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [DynamicDiscountingController],
  providers: [DynamicDiscountingService],
  exports: [DynamicDiscountingService],
})
export class DynamicDiscountingModule {}
