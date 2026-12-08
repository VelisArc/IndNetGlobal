import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { ChaosEngineeringService } from './services/chaos-engineering.service';
import { ChaosEngineeringController } from './controllers/chaos-engineering.controller';

import {
  ChaosExperiment,
  ChaosExperimentRun,
  ChaosGameDay,
  ChaosGameDayExperiment,
  ChaosEnvironment,
  ChaosSafetyRule,
  ChaosMetric,
  ChaosBlastRadiusAnalysis,
  ChaosReliabilityScore,
} from './entities/chaos-engineering.entity';

import { Organization, User } from '../iam/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ChaosExperiment,
      ChaosExperimentRun,
      ChaosGameDay,
      ChaosGameDayExperiment,
      ChaosEnvironment,
      ChaosSafetyRule,
      ChaosMetric,
      ChaosBlastRadiusAnalysis,
      ChaosReliabilityScore,
      Organization,
      User,
    ]),
    EventEmitterModule.forRoot(),
    NotificationsModule,
    AuthModule,
  ],
  controllers: [ChaosEngineeringController],
  providers: [ChaosEngineeringService],
  exports: [ChaosEngineeringService],
})
export class ChaosEngineeringModule {}