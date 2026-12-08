import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { DecisionRegisterModule } from '../decision-register/decision-register.module';
import { WebhooksModule } from '../webhooks/webhooks.module';
import {
  PolicyDefinition,
  PolicyEvaluation,
  PolicyException,
  PolicyRule,
} from './entities';
import { PolicyAsCodeController } from './policy-as-code.controller';
import { PolicyAsCodeScheduler } from './policy-as-code.scheduler';
import { PolicyAsCodeService } from './policy-as-code.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    AuditModule,
    WebhooksModule,
    DecisionRegisterModule,
    TypeOrmModule.forFeature([
      PolicyDefinition,
      PolicyRule,
      PolicyEvaluation,
      PolicyException,
    ]),
  ],
  controllers: [PolicyAsCodeController],
  providers: [PolicyAsCodeService, PolicyAsCodeScheduler],
  exports: [PolicyAsCodeService],
})
export class PolicyAsCodeModule {}
