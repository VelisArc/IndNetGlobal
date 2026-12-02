import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { InventoryItem } from '../inventory/entities';
import { AuditModule } from '../audit/audit.module';
import {
  ReturnAuthorization,
  ReturnInspection,
  ReturnItem,
  ReturnReason,
  ReturnShipment,
  ReturnsAnalytics,
} from './entities/returns.entity';
import { ReturnsController } from './returns.controller';
import { ReturnsService } from './returns.service';

/**
 * Reverse logistics: RMA lifecycle from request to credit memo, inspection,
 * disposition-aware recovery, inventory restock, carrier shipments and
 * daily analytics snapshots. Tenant-scoped end to end.
 */
@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      ReturnAuthorization,
      ReturnItem,
      ReturnInspection,
      ReturnShipment,
      ReturnReason,
      ReturnsAnalytics,
      InventoryItem,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [ReturnsController],
  providers: [ReturnsService],
  exports: [ReturnsService],
})
export class ReturnsModule {}
