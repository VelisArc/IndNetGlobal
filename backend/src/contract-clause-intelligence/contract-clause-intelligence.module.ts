import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  ContractClause,
  ContractClauseTemplate,
  ContractClauseExtractionJob,
} from './entities';
import { ContractClauseIntelligenceService } from './contract-clause-intelligence.service';
import { ContractClauseIntelligenceController } from './contract-clause-intelligence.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ContractClause,
      ContractClauseTemplate,
      ContractClauseExtractionJob,
    ]),
    AuditModule,
  ],
  providers: [ContractClauseIntelligenceService],
  controllers: [ContractClauseIntelligenceController],
  exports: [ContractClauseIntelligenceService],
})
export class ContractClauseIntelligenceModule {}
