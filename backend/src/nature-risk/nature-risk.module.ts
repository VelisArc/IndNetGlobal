import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { NatureRiskAssessment } from './entities/nature-risk-assessment.entity';
import { NatureRiskController } from './nature-risk.controller';
import { NatureRiskService } from './nature-risk.service';

@Module({
  imports: [AuditModule, TypeOrmModule.forFeature([NatureRiskAssessment])],
  controllers: [NatureRiskController],
  providers: [NatureRiskService],
  exports: [NatureRiskService],
})
export class NatureRiskModule {}
