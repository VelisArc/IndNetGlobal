import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SecurityComplianceService } from './services/security-compliance.service';
import { SecurityComplianceController } from './controllers/security-compliance.controller';
import { SecurityThreat, SecurityVulnerability, SecurityIncident, ComplianceFramework, ComplianceControl, SecurityPolicy, SecurityAccessReview, SecurityAuditLog } from './entities/security-compliance.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SecurityThreat,
      SecurityVulnerability,
      SecurityIncident,
      ComplianceFramework,
      ComplianceControl,
      SecurityPolicy,
      SecurityAccessReview,
      SecurityAuditLog,
    ]),
  ],
  controllers: [SecurityComplianceController],
  providers: [SecurityComplianceService],
  exports: [SecurityComplianceService, TypeOrmModule],
})
export class AdvancedSecurityComplianceModule {}