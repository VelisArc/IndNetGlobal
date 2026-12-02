import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { SupplierRiskAssessment } from './entities/supplier-risk-assessment.entity';
import { SupplierRiskIntelligenceController } from './supplier-risk-intelligence.controller';
import { SupplierRiskIntelligenceService } from './supplier-risk-intelligence.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([SupplierRiskAssessment]),
  ],
  controllers: [SupplierRiskIntelligenceController],
  providers: [SupplierRiskIntelligenceService],
  exports: [SupplierRiskIntelligenceService],
})
export class SupplierRiskIntelligenceModule {}
