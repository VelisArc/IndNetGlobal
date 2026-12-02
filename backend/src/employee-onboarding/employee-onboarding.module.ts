import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  OnboardingPlan,
  OnboardingTask,
  OnboardingInstance,
  OffboardingProcess,
  OffboardingTask,
} from './entities';
import { EmployeeOnboardingController } from './employee-onboarding.controller';
import { EmployeeOnboardingService } from './employee-onboarding.service';

/** Employee onboarding & offboarding: plans, task checklists, instance runs and exit clearance. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      OnboardingPlan,
      OnboardingTask,
      OnboardingInstance,
      OffboardingProcess,
      OffboardingTask,
    ]),
  ],
  controllers: [EmployeeOnboardingController],
  providers: [EmployeeOnboardingService],
  exports: [EmployeeOnboardingService],
})
export class EmployeeOnboardingModule {}
