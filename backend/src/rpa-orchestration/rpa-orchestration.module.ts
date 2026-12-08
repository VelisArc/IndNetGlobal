import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { RpaBot, RpaExecution } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { RpaOrchestrationService } from './services/rpa-orchestration.service';
import { RpaOrchestrationController } from './controllers/rpa-orchestration.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      RpaBot,
      RpaExecution,
      Organization,
      User,
    ]),
  ],
  controllers: [RpaOrchestrationController],
  providers: [RpaOrchestrationService],
  exports: [RpaOrchestrationService],
})
export class RpaOrchestrationModule {}
