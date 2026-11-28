import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BlockchainService } from './blockchain.service';
import { BlockchainController } from './blockchain.controller';
import { SmartContractService } from './smart-contract.service';
import { TraceabilityService } from './traceability.service';
import { TokenizationService } from './tokenization.service';
import { OracleService } from './oracle.service';
import {
  BlockchainNetwork,
  SmartContract,
  Transaction,
  Token,
  TraceabilityRecord,
  SupplyChainEvent,
  OracleDataFeed,
} from './entities';
import { ProcurementModule } from '../procurement/procurement.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ShipmentModule } from '../shipment/shipment.module';
import { DocumentModule } from '../document/document.module';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BlockchainNetwork,
      SmartContract,
      Transaction,
      Token,
      TraceabilityRecord,
      SupplyChainEvent,
      OracleDataFeed,
    ]),
    ProcurementModule,
    InventoryModule,
    ShipmentModule,
    DocumentModule,
    AuditModule,
    NotificationsModule,
    AiMlModule,
  ],
  controllers: [BlockchainController],
  providers: [
    BlockchainService,
    SmartContractService,
    TraceabilityService,
    TokenizationService,
    OracleService,
  ],
  exports: [
    BlockchainService,
    SmartContractService,
    TraceabilityService,
    TokenizationService,
    OracleService,
  ],
})
export class BlockchainModule {}