import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { InboundModule } from '../inbound/inbound.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  TransportBooking,
  TransportCarrier,
  TransportRateCard,
} from './entities/transport.entity';
import { TransportController } from './transport.controller';
import { TransportService } from './transport.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TransportCarrier,
      TransportRateCard,
      TransportBooking,
    ]),
    AuditModule,
    InboundModule,
    WebhooksModule,
  ],
  controllers: [TransportController],
  providers: [TransportService],
  exports: [TransportService],
})
export class TransportModule {}
