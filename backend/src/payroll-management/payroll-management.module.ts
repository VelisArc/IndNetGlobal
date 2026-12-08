import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PayrollRun } from './entities/payroll-run.entity';
import { PayrollPayslip } from './entities/payroll-payslip.entity';
import { PayrollAdjustment } from './entities/payroll-adjustment.entity';
import { PayrollTaxSlab } from './entities/payroll-tax-slab.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { PayrollManagementService } from './services/payroll-management.service';
import { PayrollManagementController } from './controllers/payroll-management.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PayrollRun,
      PayrollPayslip,
      PayrollAdjustment,
      PayrollTaxSlab,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [PayrollManagementController],
  providers: [PayrollManagementService],
  exports: [PayrollManagementService, TypeOrmModule],
})
export class PayrollManagementModule {}
