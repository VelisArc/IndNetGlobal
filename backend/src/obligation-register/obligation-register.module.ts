import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  Obligation,
  ObligationEvidence,
  ObligationEscalation,
  ObligationEvent,
} from './entities';
import { ObligationRegisterService } from './obligation-register.service';
import { ObligationRegisterScheduler } from './obligation-register.scheduler';
import { ObligationRegisterController } from './obligation-register.controller';
import { AuditModule } from '../audit/audit.module';
import { DecisionRegisterModule } from '../decision-register/decision-register.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Obligation,
      ObligationEvidence,
      ObligationEscalation,
      ObligationEvent,
    ]),
    ScheduleModule.forRoot(),
    AuditModule,
    DecisionRegisterModule,
  ],
  controllers: [ObligationRegisterController],
  providers: [ObligationRegisterService, ObligationRegisterScheduler],
  exports: [ObligationRegisterService, TypeOrmModule],
})
export class ObligationRegisterModule {}
