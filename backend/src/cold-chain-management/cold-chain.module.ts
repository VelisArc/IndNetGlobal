import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  ColdChainAsset,
  ColdChainShipment,
  ColdChainTemperatureLog,
  ColdChainComplianceRule,
  ColdChainAlert,
  ColdChainCertificate,
} from './entities';
import { ColdChainController } from './cold-chain.controller';
import { ColdChainService } from './cold-chain.service';

/** Cold chain logistics: temperature-controlled assets, shipments, excursion alerts and compliance. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      ColdChainAsset,
      ColdChainShipment,
      ColdChainTemperatureLog,
      ColdChainComplianceRule,
      ColdChainAlert,
      ColdChainCertificate,
    ]),
  ],
  controllers: [ColdChainController],
  providers: [ColdChainService],
  exports: [ColdChainService],
})
export class ColdChainModule {}
