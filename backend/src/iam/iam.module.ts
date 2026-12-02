import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IamService } from './iam.service';
import { IamController } from './iam.controller';
import { User } from './entities/user.entity';
import { Organization } from './entities/organization.entity';
import { Team } from './entities/team.entity';
import { OrganizationConnection } from './entities/organization-connection.entity';
import { ProductConnection } from './entities/product-connection.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { Product } from '../catalog/entities/product.entity';
import { UserRepository } from './repositories/user.repository';
import { OrganizationRepository } from './repositories/organization.repository';
import { TeamRepository } from './repositories/team.repository';
import { AuditModule } from '../audit/audit.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { OrganizationRoleRequest } from './entities/organization-role-request.entity';
import { SecurityAuditLog } from './entities/security-audit-log.entity';
import { OrganizationSecuritySetting } from './entities/organization-security-setting.entity';

// Advanced IAM entities
import { RoleTemplate } from './entities/role-template.entity';
import { PermissionPolicy } from './entities/permission-policy.entity';
import { AccessRequest } from './entities/access-request.entity';
import { JitAccessToken } from './entities/jit-access-token.entity';
import { SessionAnalytics } from './entities/session-analytics.entity';

// Advanced IAM repositories
import { RoleTemplateRepository } from './repositories/role-template.repository';
import { PermissionPolicyRepository } from './repositories/permission-policy.repository';
import { SessionAnalyticsRepository } from './repositories/session-analytics.repository';

// Advanced IAM service
import { AdvancedIamService } from '../advanced-iam/advanced-iam.service';

// Advanced IAM controller
import { AdvancedIamController } from './controllers/advanced-iam.controller';

@Module({
  imports: [
    AuditModule,
    EntitlementsModule,
    NotificationsModule,
    TypeOrmModule.forFeature([
      User,
      Organization,
      Team,
      OrganizationConnection,
      ProductConnection,
      CompanyProfile,
      Product,
      OrganizationRoleRequest,
      SecurityAuditLog,
      OrganizationSecuritySetting,
      // Advanced IAM entities
      RoleTemplate,
      PermissionPolicy,
      AccessRequest,
      JitAccessToken,
      SessionAnalytics,
    ]),
  ],
  controllers: [IamController, AdvancedIamController],
  providers: [
    IamService,
    UserRepository,
    OrganizationRepository,
    TeamRepository,
    // Advanced IAM providers
    RoleTemplateRepository,
    PermissionPolicyRepository,
    SessionAnalyticsRepository,
    AdvancedIamService,
  ],
  exports: [
    IamService,
    UserRepository,
    OrganizationRepository,
    TeamRepository,
    TypeOrmModule,
    // Advanced IAM exports
    AdvancedIamService,
  ],
})
export class IamModule {}
