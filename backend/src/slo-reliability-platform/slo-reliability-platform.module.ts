import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';

import { ServiceLevelObjective, SLOMeasurement } from './entities';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { DecisionRegisterModule } from '../decision-register/decision-register.module';

import { SloReliabilityPlatformService } from './services/slo-reliability-platform.service';
import { SloReliabilityPlatformController } from './controllers/slo-reliability-platform.controller';
import { SloReliabilityPlatformScheduler } from './slo-reliability-platform.scheduler';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    DecisionRegisterModule,
    TypeOrmModule.forFeature([
      ServiceLevelObjective,
      SLOMeasurement,
      Organization,
      User,
    ]),
  ],
  controllers: [SloReliabilityPlatformController],
  providers: [SloReliabilityPlatformService, SloReliabilityPlatformScheduler],
  exports: [SloReliabilityPlatformService, SloReliabilityPlatformScheduler],
})
export class SloReliabilityPlatformModule {}
