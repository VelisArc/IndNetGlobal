import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { CustomerJourneyService } from './services/customer-journey.service';
import { CustomerJourneyController } from './controllers/customer-journey.controller';

import {
  CustomerJourney,
  JourneyStep,
  JourneyParticipant,
  JourneyTemplate,
  JourneySegment,
  JourneyAnalytics,
  JourneyStepAnalytics,
  JourneyABTest,
  JourneyPersonalizationRule,
} from './entities/customer-journey.entity';

import { Organization, User } from '../iam/entities';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CustomerJourney,
      JourneyStep,
      JourneyParticipant,
      JourneyTemplate,
      JourneySegment,
      JourneyAnalytics,
      JourneyStepAnalytics,
      JourneyABTest,
      JourneyPersonalizationRule,
      Organization,
      User,
    ]),
    EventEmitterModule.forRoot(),
    NotificationsModule,
    AuthModule,
  ],
  controllers: [CustomerJourneyController],
  providers: [CustomerJourneyService],
  exports: [CustomerJourneyService],
})
export class CustomerJourneyModule {}