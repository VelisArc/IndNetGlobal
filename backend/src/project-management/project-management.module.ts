import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import {
  Project,
  ProjectTask,
  ProjectMilestone,
  ProjectResource,
  ProjectRisk,
  ProjectTimeEntry,
} from './entities';
import { ProjectManagementService } from './services/project-management.service';
import { ProjectManagementController } from './project-management.controller';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Project,
      ProjectTask,
      ProjectMilestone,
      ProjectResource,
      ProjectRisk,
      ProjectTimeEntry,
    ]),
    ScheduleModule,
    IamModule,
    NotificationsModule,
    AuditModule,
    CacheModule,
  ],
  controllers: [ProjectManagementController],
  providers: [ProjectManagementService],
  exports: [ProjectManagementService],
})
export class ProjectManagementModule {}
