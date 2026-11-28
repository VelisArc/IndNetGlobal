import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataPolicy } from './entities/data-policy.entity';
import { DataClassification } from './entities/data-classification.entity';
import { DataQualityRule } from './entities/data-quality-rule.entity';
import { DataLineage } from './entities/data-lineage.entity';
import { DataAccessRequest } from './entities/data-access-request.entity';
import { DataRetentionPolicy } from './entities/data-retention-policy.entity';
import { DataGovernanceService } from './services/data-governance.service';
import { DataClassificationService } from './services/data-classification.service';
import { DataQualityService } from './services/data-quality.service';
import { DataLineageService } from './services/data-lineage.service';
import { DataAccessService } from './services/data-access.service';
import { DataRetentionService } from './services/data-retention.service';
import { DataGovernanceController } from './controllers/data-governance.controller';
import { IamModule } from '../iam/iam.module';
import { CatalogModule } from '../catalog/catalog.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdvancedWorkflowModule } from '../advanced-workflow/advanced-workflow.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DataPolicy,
      DataClassification,
      DataQualityRule,
      DataLineage,
      DataAccessRequest,
      DataRetentionPolicy,
    ]),
    IamModule,
    CatalogModule,
    AuditModule,
    NotificationsModule,
    AdvancedWorkflowModule,
  ],
  controllers: [DataGovernanceController],
  providers: [
    DataGovernanceService,
    DataClassificationService,
    DataQualityService,
    DataLineageService,
    DataAccessService,
    DataRetentionService,
  ],
  exports: [
    DataGovernanceService,
    DataClassificationService,
    DataQualityService,
    DataLineageService,
    DataAccessService,
    DataRetentionService,
  ],
})
export class DataGovernanceModule {}