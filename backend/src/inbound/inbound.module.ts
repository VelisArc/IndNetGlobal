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
} from './entities/inbound-return.entity';
import { InboundController } from './inbound.controller';
import { InboundService } from './inbound.service';
import { InboundReturnsService } from './inbound-returns.service';
import { PoInboundSubscriber } from './po-inbound.subscriber';
@Module({
  imports: [
    OperationsModule,
    TypeOrmModule.forFeature([
      InboundPlan,
      InboundReceipt,
      InboundEvent,
      InboundReturn,
      InboundReturnEvent,
    ]),
  ],
  controllers: [InboundController],
  providers: [InboundService, InboundReturnsService, PoInboundSubscriber],
  exports: [InboundService, InboundReturnsService],
})
export class InboundModule {}
