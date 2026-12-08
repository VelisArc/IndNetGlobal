import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CloudCostRecord } from './entities/cloud-cost-record.entity';
import { CloudBudget } from './entities/cloud-budget.entity';
import { CloudOptimizationRecommendation } from './entities/cloud-optimization-recommendation.entity';
import { CloudCommitment } from './entities/cloud-commitment.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { CloudFinopsService } from './services/cloud-finops.service';
import { CloudFinopsController } from './controllers/cloud-finops.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CloudCostRecord,
      CloudBudget,
      CloudOptimizationRecommendation,
      CloudCommitment,
      Organization,
      User,
    ]),
    AuditModule,
  ],
  controllers: [CloudFinopsController],
  providers: [CloudFinopsService],
  exports: [CloudFinopsService, TypeOrmModule],
})
export class CloudFinopsModule {}
