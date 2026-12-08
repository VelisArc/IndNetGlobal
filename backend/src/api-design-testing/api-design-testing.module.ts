import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ApiTestSuite, ApiTestRun } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { ApiDesignTestingService } from './services/api-design-testing.service';
import { ApiDesignTestingController } from './controllers/api-design-testing.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiTestSuite,
      ApiTestRun,
      Organization,
      User,
    ]),
  ],
  controllers: [ApiDesignTestingController],
  providers: [ApiDesignTestingService],
  exports: [ApiDesignTestingService],
})
export class ApiDesignTestingModule {}
