import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessRulesService } from './services/business-rules.service';
import { BusinessRulesController } from './controllers/business-rules.controller';
import { BusinessRule } from './entities/business-rule.entity';
import { BusinessRuleExecution } from './entities/business-rule.entity';
import { BusinessRuleTemplate } from './entities/business-rule.entity';
import { BusinessRuleSet } from './entities/business-rule.entity';
import { Organization } from '../iam/entities/organization.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      BusinessRule,
      BusinessRuleExecution,
      BusinessRuleTemplate,
      BusinessRuleSet,
      Organization,
    ]),
  ],
  controllers: [BusinessRulesController],
  providers: [BusinessRulesService],
  exports: [BusinessRulesService, TypeOrmModule],
})
export class AiBusinessRulesModule {}