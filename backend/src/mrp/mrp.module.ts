import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { MrpService } from './mrp.service';
import { MrpController } from './mrp.controller';
import {
  MrpBom,
  MrpDemand,
  MrpEvent,
  MrpItem,
  MrpPlannedOrder,
  MrpRequirement,
  MrpRun,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { ProcurementModule } from '../procurement/procurement.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MrpItem,
      MrpBom,
      MrpDemand,
      MrpRun,
      MrpRequirement,
      MrpPlannedOrder,
      MrpEvent,
      Organization,
    ]),
    AuditModule,
    NotificationsModule,
    DomainEventsModule,
    ProcurementModule,
  ],
  controllers: [MrpController],
  providers: [MrpService],
  exports: [MrpService],
})
export class MrpModule {}
