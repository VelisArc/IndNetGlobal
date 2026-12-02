import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuditModule } from '../audit/audit.module';

import { AssetMovement } from './entities/asset-movement.entity';
import { DepreciationEntry } from './entities/depreciation-entry.entity';
import { DepreciationRun } from './entities/depreciation-run.entity';
import { FixedAsset } from './entities/fixed-asset.entity';
import { DepreciationController } from './depreciation.controller';
import { DepreciationService } from './depreciation.service';

/**
 * Fixed-asset register and depreciation engine (straight line, declining
 * balance, units of production), with postings, reversals, impairment and
 * disposal — all scoped per organization.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([FixedAsset, DepreciationRun, DepreciationEntry, AssetMovement]),
    AuditModule,
  ],
  controllers: [DepreciationController],
  providers: [DepreciationService],
  exports: [DepreciationService],
})
export class DepreciationModule {}