import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

import {
  EventStream,
  EventSchema,
  SchemaCompatibilityCheck,
  StreamProcessor,
  ProcessorInstance,
  EventReplay,
  ReplayCheckpoint,
  DeadLetterQueue,
  DeadLetterRetryPolicy,
  ConsumerGroup,
  ConsumerGroupMember,
  ConsumerGroupOffset,
  EventCorrelation,
  CorrelationRule,
} from './entities';

import { EventStreamingPlatformV2Service } from './services/event-streaming-platform-v2.service';
import { EventStreamingPlatformV2Controller } from './controllers/event-streaming-platform-v2.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    TypeOrmModule.forFeature([
      EventStream,
      EventSchema,
      SchemaCompatibilityCheck,
      StreamProcessor,
      ProcessorInstance,
      EventReplay,
      ReplayCheckpoint,
      DeadLetterQueue,
      DeadLetterRetryPolicy,
      ConsumerGroup,
      ConsumerGroupMember,
      ConsumerGroupOffset,
      EventCorrelation,
      CorrelationRule,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [EventStreamingPlatformV2Controller],
  providers: [EventStreamingPlatformV2Service],
  exports: [EventStreamingPlatformV2Service],
})
export class EventStreamingPlatformV2Module {}