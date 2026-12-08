import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  ApiLifecyclePolicy,
  ApiLifecycleVersion,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AdvancedApiLifecycleService } from './services/advanced-api-lifecycle.service';
import { AdvancedApiLifecycleController } from './controllers/advanced-api-lifecycle.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiLifecyclePolicy,
      ApiLifecycleVersion,
      Organization,
      User,
    ]),
  ],
  controllers: [AdvancedApiLifecycleController],
  providers: [AdvancedApiLifecycleService],
  exports: [AdvancedApiLifecycleService],
})
export class AdvancedApiLifecycleModule {}
