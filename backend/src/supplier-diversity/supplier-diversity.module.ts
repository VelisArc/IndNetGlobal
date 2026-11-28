import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SupplierDiversityService } from './supplier-diversity.service';
import { SupplierDiversityController } from './supplier-diversity.controller';
import { CertificationService } from './services/certification.service';
import { DiversityAnalyticsService } from './services/diversity-analytics.service';
import { ReportingService } from './services/reporting.service';
import { SupplierDiversityProfileEntity } from './entities/supplier-diversity-profile.entity';
import { CertificationEntity } from './entities/certification.entity';
import { DiversityMetricEntity } from './entities/diversity-metric.entity';
import { DiversityReportEntity } from './entities/diversity-report.entity';
import { SpendAnalysisEntity } from './entities/spend-analysis.entity';
import { ProcurementModule } from '../procurement/procurement.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplierDiversityProfileEntity,
      CertificationEntity,
      DiversityMetricEntity,
      DiversityReportEntity,
      SpendAnalysisEntity,
    ]),
    ProcurementModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [SupplierDiversityController],
  providers: [SupplierDiversityService, CertificationService, DiversityAnalyticsService, ReportingService],
  exports: [SupplierDiversityService, CertificationService, DiversityAnalyticsService, ReportingService],
})
export class SupplierDiversityModule {}
