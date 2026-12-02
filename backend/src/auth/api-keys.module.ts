import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { User } from '../iam/entities/user.entity';
import { Organization } from '../iam/entities/organization.entity';
import { CompanyProfile } from '../public-profile/entities/company-profile.entity';
import { ApiKey } from './entities/api-key.entity';
import { ApiKeyService } from './services/api-key.service';
import { ApiKeysExpandedService } from './api-keys-expanded.service';
import {
  PlatformApiKeysController,
  WorkspaceApiKeysController,
} from './api-keys.controller';
import { ApiKeysExpandedController } from './api-keys-expanded.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ApiKey, User, Organization, CompanyProfile]),
    AuditModule,
  ],
  providers: [ApiKeyService, ApiKeysExpandedService],
  controllers: [
    WorkspaceApiKeysController,
    PlatformApiKeysController,
    ApiKeysExpandedController,
  ],
  exports: [ApiKeyService, ApiKeysExpandedService],
})
export class ApiKeysModule {}
