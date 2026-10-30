import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IamService } from './iam.service';
import { IamController } from './iam.controller';
import { User } from './entities/user.entity';
import { Organization } from './entities/organization.entity';
import { Team } from './entities/team.entity';
import { OrganizationConnection } from './entities/organization-connection.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { UserRepository } from './repositories/user.repository';
import { OrganizationRepository } from './repositories/organization.repository';
import { TeamRepository } from './repositories/team.repository';
import { AuditModule } from '../audit/audit.module';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { NotificationsModule } from '../notifications/notifications.module';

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
      CompanyProfile,
    ]),
  ],
  controllers: [IamController],
  providers: [
    IamService,
    UserRepository,
    OrganizationRepository,
    TeamRepository,
  ],
  exports: [IamService, UserRepository, OrganizationRepository, TeamRepository],
})
export class IamModule {}
