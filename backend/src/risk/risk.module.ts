import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { SupplierBlacklist } from '../procurement/entities/supplier-blacklist.entity';
import { RateContract } from '../procurement/entities/rate-contract.entity';
import { QualityNcr } from '../quality/entities/quality-ncr.entity';
import { Dispute } from '../dispute/entities/dispute.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { VerificationCase } from '../public-profile/entities/verification-case.entity';
import {
  SupplierRiskConfig,
  SupplierRiskSnapshot,
} from './entities';
import { RiskController } from './risk.controller';
import { RiskService } from './risk.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplierRiskConfig,
      SupplierRiskSnapshot,
      PurchaseOrder,
      SupplierBlacklist,
      RateContract,
      QualityNcr,
      Dispute,
      SupplierProfile,
      VerificationCase,
      User,
      Organization,
    ]),
    AuditModule,
  ],
  controllers: [RiskController],
  providers: [RiskService],
  exports: [RiskService],
})
export class RiskModule {}