import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ProcessMiningAnalysis, ProcessVariant } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { ProcessMiningAdvancedService } from './services/process-mining-advanced.service';
import { ProcessMiningAdvancedController } from './controllers/process-mining-advanced.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProcessMiningAnalysis,
      ProcessVariant,
      Organization,
      User,
    ]),
  ],
  controllers: [ProcessMiningAdvancedController],
  providers: [ProcessMiningAdvancedService],
  exports: [ProcessMiningAdvancedService],
})
export class ProcessMiningAdvancedModule {}
