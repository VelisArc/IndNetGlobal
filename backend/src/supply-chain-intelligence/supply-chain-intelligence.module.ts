import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SupplyChainIntelligenceService } from './services/supply-chain-intelligence.service';
import { SupplyChainIntelligenceController } from './controllers/supply-chain-intelligence.controller';

@Module({
  imports: [AuditModule, NotificationsModule],
  providers: [SupplyChainIntelligenceService],
  controllers: [SupplyChainIntelligenceController],
  exports: [SupplyChainIntelligenceService],
})
export class SupplyChainIntelligenceModule {}
