import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { DecisionRegisterModule } from '../decision-register/decision-register.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  BenefitInitiative,
  BenefitMeasurement,
  BenefitMilestone,
} from './entities';
import { BenefitsRealizationController } from './benefits-realization.controller';
import { BenefitsRealizationScheduler } from './benefits-realization.scheduler';
import { BenefitsRealizationService } from './benefits-realization.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuditModule,
    WebhooksModule,
    DecisionRegisterModule,
    TypeOrmModule.forFeature([BenefitInitiative, BenefitMeasurement, BenefitMilestone]),
  ],
  controllers: [BenefitsRealizationController],
  providers: [BenefitsRealizationService, BenefitsRealizationScheduler],
  exports: [BenefitsRealizationService],
})
export class BenefitsRealizationModule {}
