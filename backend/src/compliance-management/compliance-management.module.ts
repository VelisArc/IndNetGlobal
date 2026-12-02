import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import { ComplianceManagementController } from './compliance-management.controller';
import { ComplianceRequirementService } from './services/compliance-requirement.service';
import { ComplianceAssessmentService } from './services/compliance-assessment.service';
import { ComplianceViolationService } from './services/compliance-violation.service';
import { CompliancePolicyService } from './services/compliance-policy.service';
import {
  ComplianceRequirement,
  ComplianceAssessment,
  ComplianceViolation,
  CompliancePolicy,
} from './entities';

@Module({
  imports: [
    AuditModule,
    WebhooksModule,
    TypeOrmModule.forFeature([
      ComplianceRequirement,
      ComplianceAssessment,
      ComplianceViolation,
      CompliancePolicy,
    ]),
  ],
  controllers: [ComplianceManagementController],
  providers: [
    ComplianceRequirementService,
    ComplianceAssessmentService,
    ComplianceViolationService,
    CompliancePolicyService,
  ],
  exports: [
    ComplianceRequirementService,
    ComplianceAssessmentService,
    ComplianceViolationService,
    CompliancePolicyService,
  ],
})
export class ComplianceManagementModule {}