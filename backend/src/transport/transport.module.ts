import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { InboundModule } from '../inbound/inbound.module';
import {
  TransportBooking,
  TransportCarrier,
  TransportRateCard,
} from './entities/transport.entity';
import { TransportController } from './transport.controller';
import { TransportService } from './transport.service';

@Module({
  imports: [
    AuditModule,
    InboundModule,
    TypeOrmModule.forFeature([TransportCarrier, TransportRateCard, TransportBooking]),
  ],
  controllers: [TransportController],
  providers: [TransportService],
  exports: [TransportService],
})
export class TransportModule {}