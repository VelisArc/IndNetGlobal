import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import {
  FeatureExperiment,
  FeatureExperimentEvent,
  FeatureFlag,
} from './entities/experiment.entity';
import { FeatureExperimentsService } from './feature-experiments.service';
import { FeatureExperimentsController } from './feature-experiments.controller';

/** Organization-scoped feature flags, A/B experiments and deterministic allocation. */
@Module({
  imports: [
    AuditModule,
    TypeOrmModule.forFeature([FeatureFlag, FeatureExperiment, FeatureExperimentEvent]),
  ],
  controllers: [FeatureExperimentsController],
  providers: [FeatureExperimentsService],
  exports: [FeatureExperimentsService],
})
export class FeatureExperimentsModule {}
