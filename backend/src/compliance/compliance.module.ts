import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { Organization } from '../iam/entities/organization.entity';
import { EwayBill } from './entities/eway-bill.entity';
import { GstReturn } from './entities/gst-return.entity';
import { ItcReconciliation } from './entities/itc-reconciliation.entity';
import { TaxInvoice } from './entities/tax-invoice.entity';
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
      TaxInvoice,
      EwayBill,
      GstReturn,
      ItcReconciliation,
      ComplianceTaxProfile,
      ComplianceHsnCode,
      ComplianceDocument,
      ComplianceFiling,
      Organization,
    ]),
  ],
  controllers: [ComplianceController],
  providers: [ComplianceService],
  exports: [ComplianceService],
})
export class ComplianceModule {}