import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Blueprint } from '../procurement/entities/blueprint.entity';
import { BomItem } from '../procurement/entities/bom-item.entity';
import { SupplierProductMatch } from '../procurement/entities/supplier-product-match.entity';
import { RateContract } from '../procurement/entities/rate-contract.entity';
import { User } from '../iam/entities/user.entity';
import {
  BomCostSnapshot,
  BomLine,
  EngineeringChangeAction,
  EngineeringChangeOrder,
  ProductRevision,
} from './entities';
import { PlmController } from './plm.controller';
import { PlmService } from './plm.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ProductRevision,
      BomLine,
      EngineeringChangeOrder,
      EngineeringChangeAction,
      BomCostSnapshot,
      Blueprint,
      BomItem,
      SupplierProductMatch,
      RateContract,
      User,
    ]),
  ],
  controllers: [PlmController],
  providers: [PlmService],
  exports: [PlmService],
})
export class PlmModule {}
