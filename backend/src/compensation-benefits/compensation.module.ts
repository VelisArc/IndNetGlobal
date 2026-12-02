import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  PayGrade,
  CompensationPlan,
  Benefit,
  BenefitEnrollment,
  OpenEnrollment,
  BonusAward,
} from './entities';
import { CompensationController } from './compensation.controller';
import { CompensationService } from './compensation.service';

/** Compensation & benefits: pay grades, plans, benefits, enrollments, open enrollment and bonus awards. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      PayGrade,
      CompensationPlan,
      Benefit,
      BenefitEnrollment,
      OpenEnrollment,
      BonusAward,
    ]),
  ],
  controllers: [CompensationController],
  providers: [CompensationService],
  exports: [CompensationService],
})
export class CompensationModule {}
