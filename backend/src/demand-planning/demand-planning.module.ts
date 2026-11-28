import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';

import {
  DemandForecastModelEntity,
  DemandForecastEntity,
  DemandPlanEntity,
  DemandPlanVersionEntity,
  DemandSensingSignalEntity,
  DemandForecastAccuracyEntity,
  DemandPlanningScenarioEntity,
  DemandExternalFactorEntity,
} from './entities/demand-planning.entity';

import { DemandPlanningService } from './services/demand-planning.service';
import { DemandPlanningController } from './controllers/demand-planning.controller';
import { AuditModule } from '../audit/audit.module';
import { CacheModule } from '../cache/cache.module';
import { IamModule } from '../iam/iam.module';
import { AuthModule } from '../auth/auth.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DemandForecastModelEntity,
      DemandForecastEntity,
      DemandPlanEntity,
      DemandPlanVersionEntity,
      DemandSensingSignalEntity,
      DemandForecastAccuracyEntity,
      DemandPlanningScenarioEntity,
      DemandExternalFactorEntity,
    ]),
    ScheduleModule,
    EventEmitterModule,
    AuditModule,
    CacheModule,
    IamModule,
    forwardRef(() => AuthModule),
    forwardRef(() => AiMlModule),
  ],
  controllers: [DemandPlanningController],
  providers: [DemandPlanningService],
  exports: [DemandPlanningService],
})
export class DemandPlanningModule {}
