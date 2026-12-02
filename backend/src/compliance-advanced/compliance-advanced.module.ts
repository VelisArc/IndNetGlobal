import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  AdvancedComplianceService,
  ComplianceAdvancedService,
  ComplianceScreeningService,
} from './compliance-advanced.service';
import { AdvancedComplianceController } from './compliance-advanced.controller';
import { RegulatoryFiling } from './entities/regulatory-filing.entity';
import { ComplianceAudit } from './entities/compliance-audit.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    NotificationsModule,
    TypeOrmModule.forFeature([RegulatoryFiling, ComplianceAudit]),
  ],
  controllers: [AdvancedComplianceController],
  providers: [
    AdvancedComplianceService,
    { provide: ComplianceAdvancedService, useExisting: AdvancedComplianceService },
    { provide: ComplianceScreeningService, useExisting: AdvancedComplianceService },
  ],
  exports: [
    AdvancedComplianceService,
    ComplianceAdvancedService,
    ComplianceScreeningService,
  ],
})
export class AdvancedComplianceModule {}
export { AdvancedComplianceModule as ComplianceAdvancedModule };