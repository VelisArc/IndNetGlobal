import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HealthcareComplianceService } from './services/healthcare-compliance.service';
import { HealthcareComplianceController } from './controllers/healthcare-compliance.controller';
import { HealthcareComplianceProgram, HealthcareComplianceControl, HealthcareComplianceEvidence, HealthcareRiskAssessment, HealthcareIncident, HealthcareDataInventory, HealthcareBusinessAssociateAgreement, HealthcareTrainingRecord, HealthcareAuditLog } from './entities/healthcare-compliance.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      HealthcareComplianceProgram,
      HealthcareComplianceControl,
      HealthcareComplianceEvidence,
      HealthcareRiskAssessment,
      HealthcareIncident,
      HealthcareDataInventory,
      HealthcareBusinessAssociateAgreement,
      HealthcareTrainingRecord,
      HealthcareAuditLog,
    ]),
  ],
  controllers: [HealthcareComplianceController],
  providers: [HealthcareComplianceService],
  exports: [HealthcareComplianceService, TypeOrmModule],
})
export class HealthcareComplianceModule {}