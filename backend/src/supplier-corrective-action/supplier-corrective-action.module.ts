import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ContainmentAction,
  CorrectiveAction,
  QualityAgreement,
  ScaTask,
  SupplierNcr,
  SupplierScorecard,
} from './entities';
import { SupplierCorrectiveActionController } from './supplier-corrective-action.controller';
import { SupplierCorrectiveActionService } from './supplier-corrective-action.service';

/**
 * Supplier Corrective Action & Quality Agreement Management (SCAR / 8D):
 * supplier nonconformance reports, containment, the 8D corrective action
 * lifecycle, quality agreements, supplier scorecards and milestone tasks.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      SupplierNcr,
      CorrectiveAction,
      ContainmentAction,
      QualityAgreement,
      SupplierScorecard,
      ScaTask,
    ]),
  ],
  controllers: [SupplierCorrectiveActionController],
  providers: [SupplierCorrectiveActionService],
  exports: [SupplierCorrectiveActionService],
})
export class SupplierCorrectiveActionModule {}