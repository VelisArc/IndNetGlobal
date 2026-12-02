import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  CargoClaim,
  ClaimActivity,
  ClaimDenial,
  ClaimEvidence,
  ClaimReserve,
  ClaimSettlement,
} from './entities';
import { FreightClaimsController } from './freight-claims.controller';
import { FreightClaimsService } from './freight-claims.service';

/** Cargo claims against carriers: liability, reserves, settlements and appeals. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([
      CargoClaim,
      ClaimEvidence,
      ClaimReserve,
      ClaimSettlement,
      ClaimDenial,
      ClaimActivity,
    ]),
  ],
  controllers: [FreightClaimsController],
  providers: [FreightClaimsService],
  exports: [FreightClaimsService],
})
export class FreightClaimsModule {}