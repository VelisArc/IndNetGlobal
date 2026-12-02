import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  RebateAccrual,
  RebateChargeback,
  RebateClaim,
  RebateProgram,
  RebateTier,
  RebateTransaction,
} from './entities/rebate.entity';
import { RebateManagementController } from './rebate-management.controller';
import { RebateManagementService } from './rebate-management.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuditModule,
    TypeOrmModule.forFeature([
      RebateProgram,
      RebateTier,
      RebateTransaction,
      RebateAccrual,
      RebateClaim,
      RebateChargeback,
      PurchaseOrder,
    ]),
  ],
  controllers: [RebateManagementController],
  providers: [RebateManagementService],
  exports: [RebateManagementService],
})
export class RebateManagementModule {}
