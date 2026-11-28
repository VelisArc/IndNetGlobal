import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { QualityManagementService } from './quality-management.service';
import { QualityManagementController } from './quality-management.controller';
import {
  QualityInspection,
  InspectionCheck,
  Checklist,
  ChecklistItem,
  NonConformance,
  NonConformanceAction,
} from './entities/quality-inspection.entity';
import {
  QualityStandard,
  QualityStandardRevision,
  Gage,
  GageCalibration,
  CapabilityStudy,
} from './entities/quality-standard.entity';
import { Organization } from '../iam/entities/organization.entity';
import { Product } from '../catalog/entities/product.entity';
import { User } from '../iam/entities/user.entity';
import { WorkOrder } from '../manufacturing/entities/work-order.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { InventoryItem } from '../inventory/entities';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ManufacturingModule } from '../manufacturing/manufacturing.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      QualityInspection,
      InspectionCheck,
      Checklist,
      ChecklistItem,
      NonConformance,
      NonConformanceAction,
      QualityStandard,
      QualityStandardRevision,
      Gage,
      GageCalibration,
      CapabilityStudy,
      Organization,
      Product,
      User,
      WorkOrder,
      PurchaseOrder,
      InventoryItem,
    ]),
    AuditModule,
    NotificationsModule,
    ManufacturingModule,
    ProcurementModule,
    InventoryModule,
  ],
  controllers: [QualityManagementController],
  providers: [QualityManagementService],
  exports: [QualityManagementService],
})
export class QualityManagementModule {}