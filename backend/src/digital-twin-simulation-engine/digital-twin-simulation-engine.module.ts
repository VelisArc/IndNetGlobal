import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SimulationEngine, SimulationEngineExecution } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DigitalTwinSimulationEngineService } from './services/digital-twin-simulation-engine.service';
import { DigitalTwinSimulationEngineController } from './controllers/digital-twin-simulation-engine.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SimulationEngine,
      SimulationEngineExecution,
      Organization,
      User,
    ]),
  ],
  controllers: [DigitalTwinSimulationEngineController],
  providers: [DigitalTwinSimulationEngineService],
  exports: [DigitalTwinSimulationEngineService],
})
export class DigitalTwinSimulationEngineModule {}
