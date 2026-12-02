import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { Product } from '../catalog/entities/product.entity';
import { Warehouse } from '../inventory/entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { InventoryModule } from '../inventory/inventory.module';
import {
  ServiceRequest,
  ServiceAppointment,
  ServiceTask,
  ServicePart,
  ServiceTimeEntry,
  ServiceNote,
  Technician,
  TechnicianSkill,
  TechnicianSchedule,
  ServiceContract,
  ServiceContractSla,
  ServiceContractAsset,
  ServiceSla,
  DispatchBoard,
} from './entities/field-service.entity';
import { FieldServiceController } from './field-service.controller';
import { FieldServiceService } from './field-service.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      ServiceRequest,
      ServiceAppointment,
      ServiceTask,
      ServicePart,
      ServiceTimeEntry,
      ServiceNote,
      Technician,
      TechnicianSkill,
      TechnicianSchedule,
      ServiceContract,
      ServiceContractSla,
      ServiceContractAsset,
      ServiceSla,
      DispatchBoard,
      Organization,
      User,
      Product,
      Warehouse,
    ]),
    AuditModule,
    NotificationsModule,
    InventoryModule,
  ],
  controllers: [FieldServiceController],
  providers: [FieldServiceService],
  exports: [FieldServiceService],
})
export class FieldServiceModule {}
