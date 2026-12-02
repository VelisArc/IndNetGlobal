import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  WorkforceEmployee,
  WorkforceShift,
  WorkforceTimeEntry,
  WorkforceLeaveRequest,
  WorkforcePayrollPeriod,
  WorkforcePayslip,
} from './entities';
import { WorkforceController } from './workforce.controller';
import { WorkforceService } from './services/workforce.service';

/** Employees, attendance, leave approvals and deterministic payroll runs. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      WorkforceEmployee,
      WorkforceShift,
      WorkforceTimeEntry,
      WorkforceLeaveRequest,
      WorkforcePayrollPeriod,
      WorkforcePayslip,
    ]),
  ],
  controllers: [WorkforceController],
  providers: [WorkforceService],
  exports: [WorkforceService],
})
export class WorkforceModule {}
