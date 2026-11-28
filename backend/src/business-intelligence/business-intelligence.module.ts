import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { Dashboard } from './entities/dashboard.entity';
import { Widget } from './entities/widget.entity';
import { DashboardWidget } from './entities/dashboard-widget.entity';
import { Dataset } from './entities/dataset.entity';
import { Report } from './entities/report.entity';
import { ReportExecution } from './entities/report-execution.entity';
import { Alert } from './entities/alert.entity';
import { DataSource } from './entities/data-source.entity';
import { BusinessIntelligenceService } from './business-intelligence.service';
import { BusinessIntelligenceController } from './business-intelligence.controller';
import { IamModule } from '../iam/iam.module';
import { DocumentModule } from '../document/document.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';
import { EncryptionModule } from '../utils/encryption.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Dashboard,
      Widget,
      DashboardWidget,
      Dataset,
      Report,
      ReportExecution,
      Alert,
      DataSource,
    ]),
    ScheduleModule,
    IamModule,
    DocumentModule,
    NotificationsModule,
    AuditModule,
    CacheModule,
    EncryptionModule,
    forwardRef(() => AiMlModule),
  ],
  controllers: [BusinessIntelligenceController],
  providers: [BusinessIntelligenceService],
  exports: [BusinessIntelligenceService],
})
export class BusinessIntelligenceModule {}
