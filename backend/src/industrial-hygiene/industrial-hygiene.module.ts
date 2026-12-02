import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  IhAgent,
  IhControlMeasure,
  IhExposureAssessment,
  IhFitTest,
  IhIncidentExposure,
  IhSample,
  IhSamplingPlan,
} from './entities';
import { IndustrialHygieneController } from './industrial-hygiene.controller';
import { IndustrialHygieneService } from './industrial-hygiene.service';

/**
 * Industrial Hygiene & Exposure Monitoring: hazardous agents with their
 * ACGIH TLV / OSHA PEL / EU OEL limits, recurring sampling plans, personal
 * exposure samples, area exposure assessments, control measures, respirator
 * fit tests and acute exposure incidents.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      IhAgent,
      IhSamplingPlan,
      IhSample,
      IhExposureAssessment,
      IhControlMeasure,
      IhFitTest,
      IhIncidentExposure,
    ]),
  ],
  controllers: [IndustrialHygieneController],
  providers: [IndustrialHygieneService],
  exports: [IndustrialHygieneService],
})
export class IndustrialHygieneModule {}