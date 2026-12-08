import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { Insight, InsightDigest } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { AutomatedInsightGenerationService } from './services/automated-insight-generation.service';
import { AutomatedInsightGenerationController } from './controllers/automated-insight-generation.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Insight,
      InsightDigest,
      Organization,
      User,
    ]),
  ],
  controllers: [AutomatedInsightGenerationController],
  providers: [AutomatedInsightGenerationService],
  exports: [AutomatedInsightGenerationService],
})
export class AutomatedInsightGenerationModule {}
