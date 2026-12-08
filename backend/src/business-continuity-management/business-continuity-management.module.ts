import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BcmPlan } from './entities/bcm-plan.entity';
import { BcmImpactAnalysis } from './entities/bcm-impact-analysis.entity';
import { BcmExercise } from './entities/bcm-exercise.entity';
import { BcmIncident } from './entities/bcm-incident.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { BusinessContinuityManagementService } from './services/business-continuity-management.service';
import { BusinessContinuityManagementController } from './controllers/business-continuity-management.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BcmPlan,
      BcmImpactAnalysis,
      BcmExercise,
      BcmIncident,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [BusinessContinuityManagementController],
  providers: [BusinessContinuityManagementService],
  exports: [BusinessContinuityManagementService, TypeOrmModule],
})
export class BusinessContinuityManagementModule {}
