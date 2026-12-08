import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  PlanningScenario,
  PlanningCollaboration,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { CollaborativePlanningEngineService } from './services/collaborative-planning-engine.service';
import { CollaborativePlanningEngineController } from './controllers/collaborative-planning-engine.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PlanningScenario,
      PlanningCollaboration,
      Organization,
      User,
    ]),
  ],
  controllers: [CollaborativePlanningEngineController],
  providers: [CollaborativePlanningEngineService],
  exports: [CollaborativePlanningEngineService],
})
export class CollaborativePlanningEngineModule {}
