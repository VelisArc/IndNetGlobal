import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  RoyaltyContract,
  RoyaltyEvent,
  RoyaltyStatement,
  RoyaltyTier,
} from './entities';
import { RoyaltyController } from './royalty.controller';
import { RoyaltyService } from './royalty.service';

/** Royalty & licensing: tiered rates, minimum guarantees and advance recoupment. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      RoyaltyContract,
      RoyaltyTier,
      RoyaltyStatement,
      RoyaltyEvent,
    ]),
  ],
  controllers: [RoyaltyController],
  providers: [RoyaltyService],
  exports: [RoyaltyService],
})
export class RoyaltyModule {}