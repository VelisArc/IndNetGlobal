import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import {
  Vehicle,
  Driver,
  Trip,
  TripEvent,
  VehicleMaintenance,
  MaintenancePart,
  DriverLog,
  FuelTransaction,
  Route,
  Geofence,
  VehicleTracking,
} from './entities/fleet-management.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { Warehouse } from '../wms/entities/warehouse.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InventoryModule } from '../inventory/inventory.module';
import { WmsModule } from '../wms/wms.module';
import { IamModule } from '../iam/iam.module';
import { PublicProfileModule } from '../public-profile/public-profile.module';
import { FleetManagementService } from './services/fleet-management.service';
import { FleetManagementController } from './controllers/fleet-management.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Vehicle,
      Driver,
      Trip,
      TripEvent,
      VehicleMaintenance,
      MaintenancePart,
      DriverLog,
      FuelTransaction,
      Route,
      Geofence,
      VehicleTracking,
      Organization,
      User,
      SupplierProfile,
      Warehouse,
    ]),
    ScheduleModule,
    AuditModule,
    NotificationsModule,
    forwardRef(() => InventoryModule),
    forwardRef(() => WmsModule),
    forwardRef(() => IamModule),
    forwardRef(() => PublicProfileModule),
  ],
  providers: [FleetManagementService],
  controllers: [FleetManagementController],
  exports: [FleetManagementService],
})
export class FleetManagementModule {}
