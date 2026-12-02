import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { AutoReplenishmentController, PrivateSuppliersController } from './controller';
import { AutoReplenishmentService } from './service';
import { AutoPurchaseOrder, ReorderPoint, SupplierRanking } from './entities';

@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([ReorderPoint, AutoPurchaseOrder, SupplierRanking]),
  ],
  controllers: [AutoReplenishmentController, PrivateSuppliersController],
  providers: [AutoReplenishmentService],
  exports: [AutoReplenishmentService],
})
export class AutoReplenishmentModule {}
