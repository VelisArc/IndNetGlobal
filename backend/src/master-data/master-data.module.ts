import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MasterDataService } from './master-data.service';
import { MasterDataController } from './master-data.controller';
import {
  MasterRecord,
  MasterRecordHistory,
  MasterRecordMatch,
  Hierarchy,
  HierarchyNode,
  DataQualityRule,
  DataQualityResult,
  Stewardship,
  Workflow,
  WorkflowInstance,
} from './entities/master-data.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MasterRecord,
      MasterRecordHistory,
      MasterRecordMatch,
      Hierarchy,
      HierarchyNode,
      DataQualityRule,
      DataQualityResult,
      Stewardship,
      Workflow,
      WorkflowInstance,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [MasterDataController],
  providers: [MasterDataService],
  exports: [MasterDataService],
})
export class MasterDataModule {}