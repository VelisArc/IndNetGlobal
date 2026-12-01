import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MasterDataManagementController } from './master-data-management.controller';
import { MasterDataManagementService } from './master-data-management.service';
import { GoldenRecord } from './entities/golden-record.entity';
import { EntityMatchRule } from './entities/entity-match-rule.entity';
import { SurvivorshipRule } from './entities/survivorship-rule.entity';
import { DataQualityScore } from './entities/data-quality-score.entity';
import { MergeProposal } from './entities/merge-proposal.entity';
import { AuditModule } from '../audit/audit.module';
import { EnterpriseIntegrationBusModule } from '../enterprise-integration-bus/enterprise-integration-bus.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      GoldenRecord,
      EntityMatchRule,
      SurvivorshipRule,
      DataQualityScore,
      MergeProposal,
    ]),
    AuditModule,
    EnterpriseIntegrationBusModule,
  ],
  controllers: [MasterDataManagementController],
  providers: [MasterDataManagementService],
  exports: [MasterDataManagementService],
})
export class MasterDataManagementModule {}
