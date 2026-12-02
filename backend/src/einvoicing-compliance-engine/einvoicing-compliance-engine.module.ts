import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { EinvoiceDocument } from './entities/einvoice-document.entity';
import { EinvoiceComplianceRule } from './entities/einvoice-compliance-rule.entity';
import { EinvoiceValidationResult } from './entities/einvoice-validation-result.entity';
import { EinvoiceTransmission } from './entities/einvoice-transmission.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { EinvoicingComplianceService } from './services/einvoicing-compliance.service';
import { EinvoicingComplianceController } from './controllers/einvoicing-compliance.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EinvoiceDocument,
      EinvoiceComplianceRule,
      EinvoiceValidationResult,
      EinvoiceTransmission,
      Organization,
      User,
    ]),
  ],
  controllers: [EinvoicingComplianceController],
  providers: [EinvoicingComplianceService],
  exports: [EinvoicingComplianceService, TypeOrmModule],
})
export class EinvoicingComplianceEngineModule {}
