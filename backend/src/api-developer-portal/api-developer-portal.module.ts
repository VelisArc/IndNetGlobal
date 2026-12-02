import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ApiSpecification } from './entities/api-specification.entity';
import { ApiEndpoint } from './entities/api-endpoint.entity';
import { ApiDeveloperKey } from './entities/api-developer-key.entity';
import { ApiConsoleSession } from './entities/api-console-session.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { ApiDeveloperPortalService } from './services/api-developer-portal.service';
import { ApiDeveloperPortalController } from './controllers/api-developer-portal.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiSpecification,
      ApiEndpoint,
      ApiDeveloperKey,
      ApiConsoleSession,
      Organization,
      User,
    ]),
  ],
  controllers: [ApiDeveloperPortalController],
  providers: [ApiDeveloperPortalService],
  exports: [ApiDeveloperPortalService, TypeOrmModule],
})
export class ApiDeveloperPortalModule {}
