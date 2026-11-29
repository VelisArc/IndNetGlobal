import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ComplianceTaxProfile } from './entities/compliance-tax-profile.entity';
import { ComplianceHsnCode } from './entities/compliance-hsn-code.entity';
import { ComplianceDocument } from './entities/compliance-document.entity';
import { ComplianceFiling } from './entities/compliance-filing.entity';
import { ComplianceController } from './compliance.controller';
import { ComplianceService } from './compliance.service';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      ComplianceTaxProfile,
      ComplianceHsnCode,
      ComplianceDocument,
      ComplianceFiling,
    ]),
  ],
  controllers: [ComplianceController],
  providers: [ComplianceService],
  exports: [ComplianceService],
})
export class ComplianceModule {}