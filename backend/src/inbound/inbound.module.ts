import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OperationsModule } from '../operations/operations.module';
import {
  InboundEvent,
  InboundPlan,
  InboundReceipt,
} from './entities/inbound.entity';
import { InboundReturn } from './entities/supplier-return.entity';
import { InboundLandedCost } from './entities/landed-cost.entity';
import { InboundController } from './inbound.controller';
import { InboundService } from './inbound.service';
import { PoInboundSubscriber } from './po-inbound.subscriber';
@Module({
  imports: [
    OperationsModule,
    TypeOrmModule.forFeature([
      InboundPlan,
      InboundReceipt,
      InboundEvent,
      InboundReturn,
      InboundLandedCost,
    ]),
  ],
  controllers: [InboundController],
  providers: [InboundService, PoInboundSubscriber],
  // Logistics allocates delivered freight into landed costs through the
  // receiving service so the moving-average valuation stays single-sourced.
  exports: [InboundService],
})
export class InboundModule {}
