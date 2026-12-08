import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { BiodiversityAssessment } from './entities/biodiversity-assessment.entity';
import { BiodiversityImpactController } from './biodiversity-impact.controller';
import { BiodiversityImpactService } from './biodiversity-impact.service';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([BiodiversityAssessment])],
  controllers: [BiodiversityImpactController],
  providers: [BiodiversityImpactService],
  exports: [BiodiversityImpactService],
})
export class BiodiversityImpactModule {}
