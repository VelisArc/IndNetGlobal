import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WaveEntity, WaveOrder, WaveTaskEntity } from './entities/wave.entity';
import { WarehouseEntity } from '../wms/entities/warehouse.entity';
import { WarehouseZoneEntity } from '../wms/entities/warehouse-zone.entity';
import { LocationEntity } from '../wms/entities/location.entity';
import { InventoryEntity } from '../wms/entities/inventory.entity';
import { SlottingEntity } from './entities/slotting.entity';
import { LaborManagementEntity } from './entities/labor-management.entity';
import { WarehouseAdvancedService } from './warehouse-advanced.service';
import { WarehouseAdvancedController } from './warehouse-advanced.controller';
import { SlottingService } from './services/slotting.service';
import { LaborManagementService } from './services/labor-management.service';
import { WaveOptimizationService } from './services/wave-optimization.service';
import { InventoryOptimizationService } from './services/inventory-optimization.service';
import { WmsModule } from '../wms/wms.module';
import { InventoryModule } from '../inventory/inventory.module';
import { DigitalTwinModule } from '../digital-twin/digital-twin.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WaveEntity,
      WaveOrder,
      WaveTaskEntity,
      WarehouseEntity,
      WarehouseZoneEntity,
      LocationEntity,
      InventoryEntity,
      SlottingEntity,
      LaborManagementEntity,
    ]),
    WmsModule,
    InventoryModule,
    DigitalTwinModule,
    AiMlModule,
  ],
  controllers: [WarehouseAdvancedController],
  providers: [
    WarehouseAdvancedService,
    SlottingService,
    LaborManagementService,
    WaveOptimizationService,
    InventoryOptimizationService,
  ],
  exports: [
    WarehouseAdvancedService,
    SlottingService,
    LaborManagementService,
    WaveOptimizationService,
    InventoryOptimizationService,
  ],
})
export class WarehouseAdvancedModule {}
