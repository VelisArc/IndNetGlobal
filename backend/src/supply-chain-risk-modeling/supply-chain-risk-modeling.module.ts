import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SupplyChainRiskAssessment, RiskMitigationAction } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { SupplyChainRiskModelingService } from './services/supply-chain-risk-modeling.service';
import { SupplyChainRiskModelingController } from './controllers/supply-chain-risk-modeling.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainRiskAssessment,
      RiskMitigationAction,
      Organization,
      User,
    ]),
  ],
  controllers: [SupplyChainRiskModelingController],
  providers: [SupplyChainRiskModelingService],
  exports: [SupplyChainRiskModelingService],
})
export class SupplyChainRiskModelingModule {}
