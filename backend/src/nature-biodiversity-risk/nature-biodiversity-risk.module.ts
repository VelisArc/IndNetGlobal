import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  NbrAssessment,
  NbrBiodiversityMetric,
  NbrRiskRegister,
} from './entities';
import { NatureBiodiversityRiskService } from './nature-biodiversity-risk.service';
import { NatureBiodiversityRiskController } from './nature-biodiversity-risk.controller';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([NbrAssessment, NbrBiodiversityMetric, NbrRiskRegister]),
    AuditModule,
    AuthModule,
  ],
  controllers: [NatureBiodiversityRiskController],
  providers: [NatureBiodiversityRiskService],
  exports: [NatureBiodiversityRiskService],
})
export class NatureBiodiversityRiskModule {}
