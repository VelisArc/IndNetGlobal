import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AutomationPolicy, AutomationExecution } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AutonomousOperationsService } from './services/autonomous-operations.service';
import { AutonomousOperationsController } from './controllers/autonomous-operations.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AutomationPolicy,
      AutomationExecution,
      Organization,
      User,
    ]),
  ],
  controllers: [AutonomousOperationsController],
  providers: [AutonomousOperationsService],
  exports: [AutonomousOperationsService],
})
export class AutonomousOperationsModule {}
