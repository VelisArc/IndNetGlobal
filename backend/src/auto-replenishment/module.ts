import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ProcurementModule } from '../procurement/procurement.module';
import { AutoReplenishmentController, PrivateSuppliersController } from './controller';
import { AutoReplenishmentService } from './service';
import { AutoPurchaseOrder, ReorderPoint, SupplierRanking } from './entities';

@Module({
  imports: [
    AuditModule,
    forwardRef(() => InventoryModule),
    forwardRef(() => ProcurementModule),
    TypeOrmModule.forFeature([ReorderPoint, AutoPurchaseOrder, SupplierRanking]),
  ],
  controllers: [AutoReplenishmentController, PrivateSuppliersController],
  providers: [AutoReplenishmentService],
  exports: [AutoReplenishmentService],
})
export class AutoReplenishmentModule {}
