import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DigitalTwin, DigitalTwinSimulation } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DigitalTwinOrchestratorService } from './services/digital-twin-orchestrator.service';
import { DigitalTwinOrchestratorController } from './controllers/digital-twin-orchestrator.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DigitalTwin,
      DigitalTwinSimulation,
      Organization,
      User,
    ]),
  ],
  controllers: [DigitalTwinOrchestratorController],
  providers: [DigitalTwinOrchestratorService],
  exports: [DigitalTwinOrchestratorService],
})
export class DigitalTwinOrchestratorModule {}
