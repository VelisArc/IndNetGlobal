import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OperationsModule } from '../operations/operations.module';
import {
  InboundEvent,
  InboundPlan,
  InboundReceipt,
} from './entities/inbound.entity';
import {
  InboundReturn,
  InboundReturnEvent,
  InboundReturnRecovery,
} from './entities/inbound-return.entity';
import { InboundController } from './inbound.controller';
import { InboundService } from './inbound.service';
import { InboundReturnsService } from './inbound-returns.service';
import { PoInboundSubscriber } from './po-inbound.subscriber';
import { ReceiptLotAllocation } from './entities/receipt-lot-allocation.entity';
import { InboundPlanImport } from './entities/inbound-plan-import.entity';
import { ReceiptLotAllocationService } from './receipt-lot-allocation.service';
@Module({
  imports: [
    OperationsModule,
    TypeOrmModule.forFeature([
      InboundPlan,
      InboundReceipt,
      InboundEvent,
      InboundReturn,
      InboundReturnEvent,
      InboundReturnRecovery,
      ReceiptLotAllocation,
      InboundPlanImport,
    ]),
  ],
  controllers: [InboundController],
  providers: [InboundService, InboundReturnsService, PoInboundSubscriber, ReceiptLotAllocationService],
  exports: [InboundService, InboundReturnsService],
})
export class InboundModule {}
