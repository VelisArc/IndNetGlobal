import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  DrawbackClaim,
  DrawbackLine,
  DrawbackRate,
  FtzAdmission,
  FtzInventory,
  FtzSite,
} from './entities';
import { FtzDrawbackController } from './ftz-drawback.controller';
import { FtzDrawbackService } from './ftz-drawback.service';

/**
 * Foreign-trade zone and duty-drawback management: zone sites, admissions and
 * removals across the zone boundary, in-zone inventory balances with
 * weighted-average costs, and CBP drawback claims with their lines and rates.
 */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      FtzSite,
      FtzAdmission,
      FtzInventory,
      DrawbackClaim,
      DrawbackLine,
      DrawbackRate,
    ]),
  ],
  controllers: [FtzDrawbackController],
  providers: [FtzDrawbackService],
  exports: [FtzDrawbackService],
})
export class FtzDrawbackModule {}