import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  Certificate,
  Instrument,
  LimsEvent,
  Sample,
  Test,
} from './entities';
import { LimsController } from './lims.controller';
import { LimsService } from './lims.service';

/** Tenant-scoped laboratory sample, test and instrument management. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([Sample, Test, Instrument, Certificate, LimsEvent]),
  ],
  controllers: [LimsController],
  providers: [LimsService],
  exports: [LimsService],
})
export class LimsModule {}
