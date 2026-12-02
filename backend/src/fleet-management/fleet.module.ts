import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  FleetDriver,
  FleetEvent,
  FleetMaintenance,
  FleetTrip,
  FleetVehicle,
} from './entities';
import { FleetController } from './fleet.controller';
import { FleetService } from './fleet.service';

/** Fleet vehicle lifecycle, trips, maintenance and cost analytics. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      FleetVehicle,
      FleetDriver,
      FleetTrip,
      FleetMaintenance,
      FleetEvent,
    ]),
  ],
  controllers: [FleetController],
  providers: [FleetService],
  exports: [FleetService],
})
export class FleetModule {}