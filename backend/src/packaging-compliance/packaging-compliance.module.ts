import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  PackagingApproval,
  PackagingChange,
  PackagingMaterial,
  PackagingSpec,
  PackagingTest,
  RegulationRule,
} from './entities';
import { PackagingComplianceController } from './packaging-compliance.controller';
import { PackagingComplianceService } from './packaging-compliance.service';

/**
 * Packaging engineering and regulatory compliance: specifications, substrates,
 * declared regulations, distribution testing, artwork approval per market and
 * engineering change requests.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PackagingSpec,
      PackagingMaterial,
      RegulationRule,
      PackagingTest,
      PackagingApproval,
      PackagingChange,
    ]),
  ],
  controllers: [PackagingComplianceController],
  providers: [PackagingComplianceService],
  exports: [PackagingComplianceService],
})
export class PackagingComplianceModule {}