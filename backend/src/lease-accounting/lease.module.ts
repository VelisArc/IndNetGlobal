import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  LeaseContract,
  LeaseEvent,
  LeasePayment,
  LeaseSchedule,
} from './entities';
import { LeaseController } from './lease.controller';
import { LeaseService } from './lease.service';

/** Right-of-use lease measurement, amortisation and payment lifecycle. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      LeaseContract,
      LeasePayment,
      LeaseSchedule,
      LeaseEvent,
    ]),
  ],
  controllers: [LeaseController],
  providers: [LeaseService],
  exports: [LeaseService],
})
export class LeaseModule {}
