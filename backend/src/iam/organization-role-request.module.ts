import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OrganizationRoleRequestService } from './services/organization-role-request.service';
import { OrganizationRoleRequestController } from './controllers/organization-role-request.controller';
import { OrganizationRoleRequest } from './entities/organization-role-request.entity';
import { User } from './entities/user.entity';
import { Organization } from './entities/organization.entity';
import { OrganizationSecuritySetting } from './entities/organization-security-setting.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { RealtimeModule } from '../realtime/realtime.module';

@Module({
  imports: [
    AuditModule,
    NotificationsModule,
    RealtimeModule,
    TypeOrmModule.forFeature([
      OrganizationRoleRequest,
      User,
      Organization,
      OrganizationSecuritySetting,
    ]),
  ],
  controllers: [OrganizationRoleRequestController],
  providers: [OrganizationRoleRequestService],
  exports: [OrganizationRoleRequestService, TypeOrmModule],
})
export class OrganizationRoleRequestModule {}