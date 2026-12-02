import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { FleetVehicle } from './entities/fleet-vehicle.entity';
import { FleetManagementController } from './fleet-management.controller';
import { FleetManagementService } from './fleet-management.service';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([FleetVehicle]),
  ],
  controllers: [FleetManagementController],
  providers: [FleetManagementService],
  exports: [FleetManagementService],
})
export class FleetManagementModule {}
