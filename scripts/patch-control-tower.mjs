import fs from 'node:fs';

const service = 'backend/src/supply-chain-control-tower/services/control-tower.service.ts';
let t = fs.readFileSync(service, 'utf8');
t = t.replace(
  "import { Inventory } from '../../inventory/entities/inventory.entity';",
  "import { InventoryItem, InventoryMovement } from '../../inventory/entities';",
);
t = t.replace(
  "import { PredictiveRiskIntelligenceService } from '../../predictive-risk-intelligence/predictive-risk-intelligence.service';",
  "import { PredictiveRiskIntelligenceService } from '../../predictive-risk-intelligence/services/predictive-risk.service';",
);
t = t.replace(
  `    @InjectRepository(Inventory)
    private readonly inventoryRepository: Repository<Inventory>,`,
  `    @InjectRepository(InventoryItem)
    private readonly inventoryRepository: Repository<InventoryItem>,
    @InjectRepository(InventoryMovement)
    private readonly inventoryMovementRepository: Repository<InventoryMovement>,`,
);
fs.writeFileSync(service, t);

const moduleFile = 'backend/src/supply-chain-control-tower/supply-chain-control-tower.module.ts';
let m = fs.readFileSync(moduleFile, 'utf8');
m = m.replace(
  "import { Inventory } from '../inventory/entities/inventory.entity';",
  "import { InventoryItem, InventoryMovement } from '../inventory/entities';",
);
m = m.replace('      Inventory,', '      InventoryItem,\n      InventoryMovement,');
fs.writeFileSync(moduleFile, m);
console.log('patched control tower inventory imports');
