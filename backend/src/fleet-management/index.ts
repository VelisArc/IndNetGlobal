export { FleetManagementModule } from './fleet-management.module';
export { FleetManagementService } from './services/fleet-management.service';
export { FleetManagementController } from './controllers/fleet-management.controller';
export {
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
  VehicleType,
  VehicleStatus,
  FuelType,
  DriverStatus,
  LicenseClass,
  TripStatus,
  MaintenanceType,
  MaintenanceStatus,
  FuelTransactionType,
} from './entities/fleet-management.entity';
export * from './dto/fleet-management.dto';