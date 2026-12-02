import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EnergyManagementService } from './energy-management.service';
import { EnergyManagementController } from './energy-management.controller';
import { EnergyMeter } from './entities/energy-meter.entity';
import { EnergyConsumption } from './entities/energy-consumption.entity';
import { CarbonEmission } from './entities/carbon-emission.entity';
import { SustainabilityTarget } from './entities/sustainability-target.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    TypeOrmModule.forFeature([
      EnergyMeter,
      EnergyConsumption,
      CarbonEmission,
      SustainabilityTarget,
    ]),
  ],
  controllers: [EnergyManagementController],
  providers: [EnergyManagementService],
  exports: [EnergyManagementService],
})
export class EnergyManagementModule {}
