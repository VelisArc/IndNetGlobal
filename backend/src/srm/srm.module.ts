import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Supplier } from './entities/supplier.entity';
import { SupplierScorecard } from './entities/scorecard.entity';
import { SupplierContract } from './entities/contract.entity';
import { SupplierRisk } from './entities/risk.entity';
import { SupplierQualification } from './entities/qualification.entity';
import { SupplierOnboarding } from './entities/onboarding.entity';
import { SrmService } from './srm.service';
import { SrmController } from './srm.controller';
import { DocumentModule } from '../document/document.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Supplier,
      SupplierScorecard,
      SupplierContract,
      SupplierRisk,
      SupplierQualification,
      SupplierOnboarding,
    ]),
    DocumentModule,
    NotificationsModule,
  ],
  controllers: [SrmController],
  providers: [SrmService],
  exports: [SrmService],
})
export class SrmModule {}