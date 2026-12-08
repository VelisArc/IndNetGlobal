import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SimulationScenario, SimulationRun } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DigitalTwinSimulationService } from './services/digital-twin-simulation.service';
import { DigitalTwinSimulationController } from './controllers/digital-twin-simulation.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SimulationScenario,
      SimulationRun,
      Organization,
      User,
    ]),
  ],
  controllers: [DigitalTwinSimulationController],
  providers: [DigitalTwinSimulationService],
  exports: [DigitalTwinSimulationService],
})
export class DigitalTwinSimulationModule {}
