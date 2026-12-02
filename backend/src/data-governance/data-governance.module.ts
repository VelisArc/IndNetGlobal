import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';
import { Product } from '../catalog/entities/product.entity';
import { CrmContact } from '../crm/entities/crm-contact.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';

import { GovernanceAssessment } from './entities/governance-assessment.entity';
import { GovernanceDuplicateCandidate } from './entities/governance-duplicate-candidate.entity';
import { GovernanceMerge } from './entities/governance-merge.entity';
import { GovernanceRule } from './entities/governance-rule.entity';
import { DataGovernanceController } from './data-governance.controller';
import { DataGovernanceService } from './data-governance.service';

/**
 * Master-data governance: quality rules, assessments, duplicate detection and
 * survivorship merges over the product / supplier / contact domains.
 *
 * The governed tables are registered here (rather than importing Catalog,
 * PublicProfile or Crm) so the module stays a leaf: it can read and update the
 * master data without those modules depending back on it.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      GovernanceRule,
      GovernanceAssessment,
      GovernanceDuplicateCandidate,
      GovernanceMerge,
      Product,
      SupplierProfile,
      CrmContact,
    ]),
    AuditModule,
  ],
  controllers: [DataGovernanceController],
  providers: [DataGovernanceService],
  exports: [DataGovernanceService],
})
export class DataGovernanceModule {}