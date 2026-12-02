import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  SupplyChainNode,
  SupplyChainRelationship,
  SupplyChainRiskAssessment,
} from './entities';
import { SupplyChainMappingService } from './supply-chain-mapping.service';
import { SupplyChainMappingController } from './supply-chain-mapping.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainNode,
      SupplyChainRelationship,
      SupplyChainRiskAssessment,
    ]),
    AuditModule,
  ],
  providers: [SupplyChainMappingService],
  controllers: [SupplyChainMappingController],
  exports: [SupplyChainMappingService],
})
export class SupplyChainMappingModule {}
