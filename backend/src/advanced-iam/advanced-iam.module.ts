import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdvancedIamController } from './advanced-iam.controller';
import { AdvancedIamService } from './advanced-iam.service';
import { PermissionTemplate } from './entities/permission-template.entity';
import { AccessRequest, SessionAnalytics } from './entities/access-request.entity';
import {
  JustInTimeAccessRequest,
  RoleHierarchy,
} from './entities/jit-access.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { User } from '../iam/entities/user.entity';
import { AdvancedIamController as ExtendedAdvancedIamController } from '../iam/controllers/advanced-iam.controller';

@Module({
  imports: [
    AuditModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      PermissionTemplate,
      AccessRequest,
      SessionAnalytics,
      JustInTimeAccessRequest,
      RoleHierarchy,
      User,
    ]),
  ],
  controllers: [AdvancedIamController, ExtendedAdvancedIamController],
  providers: [AdvancedIamService],
  exports: [AdvancedIamService],
})
export class AdvancedIamModule {}
