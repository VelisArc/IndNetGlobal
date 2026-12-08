import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  SupplyChainOptimization,
  OptimizationRecommendation,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { DynamicSupplyChainOptimizerService } from './services/dynamic-supply-chain-optimizer.service';
import { DynamicSupplyChainOptimizerController } from './controllers/dynamic-supply-chain-optimizer.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupplyChainOptimization,
      OptimizationRecommendation,
      Organization,
      User,
    ]),
  ],
  controllers: [DynamicSupplyChainOptimizerController],
  providers: [DynamicSupplyChainOptimizerService],
  exports: [DynamicSupplyChainOptimizerService],
})
export class DynamicSupplyChainOptimizerModule {}
