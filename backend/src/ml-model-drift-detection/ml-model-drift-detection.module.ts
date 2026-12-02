import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { MlModel } from './entities/ml-model.entity';
import { ModelDriftReport } from './entities/model-drift-report.entity';
import { DriftAlert } from './entities/drift-alert.entity';
import { ModelPerformanceBaseline } from './entities/model-performance-baseline.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';

import { MlModelDriftService } from './services/ml-model-drift.service';
import { MlModelDriftController } from './controllers/ml-model-drift.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MlModel,
      ModelDriftReport,
      DriftAlert,
      ModelPerformanceBaseline,
      Organization,
      User,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule,
  ],
  controllers: [MlModelDriftController],
  providers: [MlModelDriftService],
  exports: [MlModelDriftService, TypeOrmModule],
})
export class MlModelDriftDetectionModule {}
