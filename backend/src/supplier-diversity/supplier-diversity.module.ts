import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import {
  DiversityAssessment,
  DiversityCertification,
  DiversityProgramConfig,
  DiversitySpendGoal,
  DiversitySupplierProfile,
  DiversityTenderRequirement,
} from './entities/supplier-diversity.entity';
import { SupplierDiversityController } from './supplier-diversity.controller';
import { SupplierDiversityService } from './supplier-diversity.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuditModule,
    TypeOrmModule.forFeature([
      DiversitySupplierProfile,
      DiversityCertification,
      DiversitySpendGoal,
      DiversityTenderRequirement,
      DiversityAssessment,
      DiversityProgramConfig,
      PurchaseOrder,
    ]),
  ],
  controllers: [SupplierDiversityController],
  providers: [SupplierDiversityService],
  exports: [SupplierDiversityService],
})
export class SupplierDiversityModule {}
