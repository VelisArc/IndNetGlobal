import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  HSCodeEntity,
  TradeRegulationEntity,
  TradePartyEntity,
  ComplianceCheckEntity,
  TradeLicenseEntity,
  CustomsDeclarationEntity,
  TradeAgreementEntity,
  SanctionsListEntity,
  PreferentialOriginCalculationEntity,
} from './entities/trade-compliance.entity';

import { TradeComplianceService } from './services/trade-compliance.service';
import { TradeComplianceController } from './controllers/trade-compliance.controller';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { Product } from '../catalog/entities/product.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { Shipment } from '../shipment/entities/shipment.entity';
import { Supplier } from '../srm/entities/supplier.entity';
import { TradeProductClassificationEntity } from './entities/trade-product-classification.entity';
import { TradeComplianceWorkspaceService } from './services/trade-compliance-workspace.service';
import {
  TradeComplianceAuditEntity,
  TradeOriginRuleEntity,
  TradePreferenceClaimEntity,
} from './entities/trade-workspace.entity';
import { TradeComplianceWorkspaceController } from './controllers/trade-compliance-workspace.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      HSCodeEntity,
      TradeRegulationEntity,
      TradePartyEntity,
      ComplianceCheckEntity,
      TradeLicenseEntity,
      CustomsDeclarationEntity,
      TradeAgreementEntity,
      SanctionsListEntity,
      PreferentialOriginCalculationEntity,
      TradeProductClassificationEntity,
      TradeComplianceAuditEntity,
      TradeOriginRuleEntity,
      TradePreferenceClaimEntity,
      Product,
      PurchaseOrder,
      Shipment,
      Supplier,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    IamModule,
    forwardRef(() => AuthModule),
  ],
  controllers: [TradeComplianceController, TradeComplianceWorkspaceController],
  providers: [TradeComplianceService, TradeComplianceWorkspaceService],
  exports: [TradeComplianceService],
})
export class TradeComplianceModule {}
