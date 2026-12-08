import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

import { ChaosEngineeringService } from './services/chaos-engineering.service';
import { ChaosEngineeringController } from './controllers/chaos-engineering.controller';

import {
  ChaosExperimentEntity,
  ExperimentRunEntity,
  ExperimentActionEntity,
  GameDayEntity,
  GameDayExperimentEntity,
  ChaosTargetEntity,
  SafetyPolicyEntity,
} from './entities/chaos-engineering.entity';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReliabilityEngineeringModule } from '../reliability-engineering/reliability-engineering.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      ChaosExperimentEntity,
      ExperimentRunEntity,
      ExperimentActionEntity,
      GameDayEntity,
      GameDayExperimentEntity,
      ChaosTargetEntity,
      SafetyPolicyEntity,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AuditModule,
    NotificationsModule,
    ReliabilityEngineeringModule,
  ],
  controllers: [ChaosEngineeringController],
  providers: [ChaosEngineeringService],
  exports: [
    ChaosEngineeringService,
    TypeOrmModule,
  ],
})
export class ChaosEngineeringFrameworkModule {}