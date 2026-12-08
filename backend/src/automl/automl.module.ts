import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AutoMLService } from './services/automl.service';
import { AutoMLController } from './controllers/automl.controller';
import { AutoMLExperiment } from './entities/automl-experiment.entity';
import { AutoMLTrial } from './entities/automl-trial.entity';
import { AutoMLModel } from './entities/automl-model.entity';
import { Organization } from '../iam/entities/organization.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      AutoMLExperiment,
      AutoMLTrial,
      AutoMLModel,
      Organization,
    ]),
  ],
  controllers: [AutoMLController],
  providers: [AutoMLService],
  exports: [AutoMLService, TypeOrmModule],
})
export class AutoMLModule {}