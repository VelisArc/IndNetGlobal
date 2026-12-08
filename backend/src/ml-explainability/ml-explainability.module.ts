import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExplainabilityService } from './services/explainability.service';
import { ExplainabilityController } from './controllers/explainability.controller';
import { ExplainabilityReport } from './entities/explainability-report.entity';
import { AutoMLModel } from '../automl/entities/automl-model.entity';
import { Organization } from '../iam/entities/organization.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ExplainabilityReport,
      AutoMLModel,
      Organization,
    ]),
  ],
  controllers: [ExplainabilityController],
  providers: [ExplainabilityService],
  exports: [ExplainabilityService, TypeOrmModule],
})
export class MlExplainabilityModule {}