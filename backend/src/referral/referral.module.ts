import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { Referral, ReferralEvent, ReferralProgram } from './entities';
import { ReferralController } from './referral.controller';
import { ReferralService } from './referral.service';

/** Referral and affiliate programmes with attribution and reward lifecycle. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([ReferralProgram, Referral, ReferralEvent]),
  ],
  controllers: [ReferralController],
  providers: [ReferralService],
  exports: [ReferralService],
})
export class ReferralModule {}