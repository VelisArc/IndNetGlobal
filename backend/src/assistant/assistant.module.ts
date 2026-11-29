import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { Quote } from '../procurement/entities/quote.entity';
import { PurchaseOrder } from '../procurement/entities/purchase-order.entity';
import { BomItem } from '../procurement/entities/bom-item.entity';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { SupplierProductMatch } from '../procurement/entities/supplier-product-match.entity';
import { InventoryItem, Warehouse } from '../inventory/entities';
import { Inquiry } from '../subscription/entities/subscription.entity';
import { SupplierProfile } from '../public-profile/entities/supplier-profile.entity';
import { OperationsModule } from '../operations/operations.module';

@Module({
  imports: [
    OperationsModule,
    TypeOrmModule.forFeature([
      Quote,
      PurchaseOrder,
      BomItem,
      Blueprint,
      SupplierProductMatch,
      InventoryItem,
      Warehouse,
      Inquiry,
      SupplierProfile,
    ]),
  ],
  controllers: [AssistantController],
  providers: [AssistantService],
  exports: [AssistantService],
})
export class AssistantModule {}
