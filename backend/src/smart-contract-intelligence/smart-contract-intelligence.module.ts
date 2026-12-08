import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SmartContract, ContractAudit } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { SmartContractIntelligenceService } from './services/smart-contract-intelligence.service';
import { SmartContractIntelligenceController } from './controllers/smart-contract-intelligence.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SmartContract,
      ContractAudit,
      Organization,
      User,
    ]),
  ],
  controllers: [SmartContractIntelligenceController],
  providers: [SmartContractIntelligenceService],
  exports: [SmartContractIntelligenceService],
})
export class SmartContractIntelligenceModule {}
