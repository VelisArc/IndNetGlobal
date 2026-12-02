import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { BusinessRulesEngineService } from './business-rules-engine.service';
import { BusinessRulesController } from './business-rules-engine.controller';
import { Rule } from './entities/rule.entity';
import { RuleExecution } from './entities/rule-execution.entity';
import { RuleSchedule } from './entities/rule-schedule.entity';
import { OperationalCockpitModule } from '../operational-cockpit/operational-cockpit.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([Rule, RuleExecution, RuleSchedule]),
    forwardRef(() => OperationalCockpitModule),
  ],
  controllers: [BusinessRulesController],
  providers: [BusinessRulesEngineService],
  exports: [BusinessRulesEngineService],
})
export class BusinessRulesEngineModule {}
