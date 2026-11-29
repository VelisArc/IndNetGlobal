import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { FreightBooking } from './entities/freight-booking.entity';
import { FreightInvoice } from './entities/freight-invoice.entity';
import { FreightLane } from './entities/freight-lane.entity';
import { FreightController } from './freight.controller';
import { FreightService } from './freight.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([FreightLane, FreightBooking, FreightInvoice]),
  ],
  controllers: [FreightController],
  providers: [FreightService],
  exports: [FreightService],
})
export class FreightModule {}