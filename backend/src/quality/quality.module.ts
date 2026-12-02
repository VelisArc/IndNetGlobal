import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { OperationsModule } from '../operations/operations.module';
import { QualityInspection } from './entities/quality-inspection.entity';
import { QualityNcr } from './entities/quality-ncr.entity';
import { QualityAuditTrail } from './entities/quality-audit.entity';
import { QualityAlert } from './entities/quality-alert.entity';
import { QualityMetric } from './entities/quality-metrics.entity';
import { QualityController } from './quality.controller';
import { QualityService } from './quality.service';

@Module({
  imports: [
    AuditModule,
    OperationsModule,
    TypeOrmModule.forFeature([
      QualityInspection,
      QualityNcr,
      QualityAuditTrail,
      QualityAlert,
      QualityMetric,
    ]),
  ],
  controllers: [QualityController],
  providers: [QualityService],
  exports: [QualityService, TypeOrmModule],
})
export class QualityModule {}
