import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  FinancialPlan,
  FinancialPlanVariance,
} from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AiFinancialPlanningService } from './services/ai-financial-planning.service';
import { AiFinancialPlanningController } from './controllers/ai-financial-planning.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FinancialPlan,
      FinancialPlanVariance,
      Organization,
      User,
    ]),
  ],
  controllers: [AiFinancialPlanningController],
  providers: [AiFinancialPlanningService],
  exports: [AiFinancialPlanningService],
})
export class AiFinancialPlanningModule {}
