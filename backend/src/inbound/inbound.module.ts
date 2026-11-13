import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OperationsModule } from '../operations/operations.module';
import {
  InboundEvent,
  InboundPlan,
  InboundReceipt,
} from './entities/inbound.entity';
import { InboundController } from './inbound.controller';
import { InboundService } from './inbound.service';
import { PoInboundSubscriber } from './po-inbound.subscriber';
@Module({
  imports: [
    OperationsModule,
    TypeOrmModule.forFeature([InboundPlan, InboundReceipt, InboundEvent]),
  ],
  controllers: [InboundController],
  providers: [InboundService, PoInboundSubscriber],
})
export class InboundModule {}
