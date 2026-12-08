import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  CbamReport,
  CbamEmissionMeasurement,
  CbamSupplierDeclaration,
} from './entities';
import { CbamComplianceService } from './cbam-compliance.service';
import { CbamComplianceController } from './cbam-compliance.controller';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([CbamReport, CbamEmissionMeasurement, CbamSupplierDeclaration]),
    AuditModule,
    AuthModule,
  ],
  controllers: [CbamComplianceController],
  providers: [CbamComplianceService],
  exports: [CbamComplianceService],
})
export class CbamComplianceModule {}
