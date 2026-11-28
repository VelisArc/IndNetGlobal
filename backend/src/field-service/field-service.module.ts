import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  Dispatch,
  Schedule,
  ServiceContract,
  Sla,
  Technician,
  TechnicianSkill,
  WorkOrder,
  WorkOrderTask,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { FieldServiceService } from './services/field-service.service';
import { FieldServiceController } from './controllers/field-service.controller';
import { SchedulingService } from './services/scheduling.service';
import { DispatchService } from './services/dispatch.service';
import { TechnicianService } from './services/technician.service';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { CatalogModule } from '../catalog/catalog.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Technician,
      WorkOrder,
      WorkOrderTask,
      Schedule,
      Dispatch,
      ServiceContract,
      Sla,
      TechnicianSkill,
      Organization,
      User,
    ]),
    AuditModule,
    NotificationsModule,
    AuthModule,
    IamModule,
    CatalogModule,
  ],
  controllers: [FieldServiceController],
  providers: [FieldServiceService, SchedulingService, DispatchService, TechnicianService],
  exports: [FieldServiceService, SchedulingService, DispatchService, TechnicianService],
})
export class FieldServiceModule {}
