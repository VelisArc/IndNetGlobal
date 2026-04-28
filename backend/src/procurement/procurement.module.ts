import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ProcurementService } from './procurement.service';
import { ProcurementController } from './procurement.controller';
import { Product } from './entities/product.entity';
import { BOMItem } from './entities/bom-item.entity';
import { SupplierProfile } from './entities/supplier-profile.entity';
import { SupplierProductMatch } from './entities/supplier-product-match.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Product, BOMItem, SupplierProfile, SupplierProductMatch])],
  providers: [ProcurementService],
  controllers: [ProcurementController],
  exports: [ProcurementService],
})
export class ProcurementModule {}
