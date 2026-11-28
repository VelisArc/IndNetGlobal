import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { EventStreamingService } from './event-streaming.service';
import { EventStreamingController } from './event-streaming.controller';
import { EventStreamingController as EventStreamingWorkspaceController } from './controllers/event-streaming.controller';
import { EventStreamingService as EventStreamingWorkspaceService } from './services/event-streaming.service';
import { EventProducerService } from './services/event-producer.service';
import { EventConsumerService } from './services/event-consumer.service';
import { EventSchemaRegistryService } from './services/event-schema-registry.service';
import { EventReplayService } from './services/event-replay.service';
import { Organization } from '../iam/entities/organization.entity';
import { KafkaProducerService } from './kafka-producer.service';
import { KafkaConsumerService } from './kafka-consumer.service';
import { PulsarProducerService } from './pulsar-producer.service';
import { PulsarConsumerService } from './pulsar-consumer.service';
import { SchemaRegistryService } from './schema-registry.service';
import { TopicManagerService } from './topic-manager.service';
import { EventProcessorService } from './event-processor.service';
import { DeadLetterQueueService } from './dead-letter-queue.service';
import { EventStreamingGateway } from './event-streaming.gateway';
import {
  EventTopic,
  EventStream,
  EventProcessingLog,
  EventSubscription,
  EventMessage,
  DeadLetterEntry,
  EventSchema,
  ConsumerGroup,
  ProcessingMetrics,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { PlatformFlagsModule } from '../platform-flags/platform-flags.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      EventTopic,
      EventStream,
      EventProcessingLog,
      EventSubscription,
      EventMessage,
      DeadLetterEntry,
      EventSchema,
      ConsumerGroup,
      ProcessingMetrics,
      Organization,
    ]),
    ConfigModule,
    AuthModule,
    IamModule,
    PlatformFlagsModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [EventStreamingWorkspaceController, EventStreamingController],
  providers: [
    EventStreamingService,
    EventStreamingWorkspaceService,
    EventProducerService,
    EventConsumerService,
    EventSchemaRegistryService,
    EventReplayService,
    KafkaProducerService,
    KafkaConsumerService,
    PulsarProducerService,
    PulsarConsumerService,
    SchemaRegistryService,
    TopicManagerService,
    EventProcessorService,
    DeadLetterQueueService,
    EventStreamingGateway,
  ],
  exports: [
    EventStreamingService,
    EventStreamingWorkspaceService,
    EventProducerService,
    EventConsumerService,
    EventSchemaRegistryService,
    EventReplayService,
    KafkaProducerService,
    KafkaConsumerService,
    PulsarProducerService,
    PulsarConsumerService,
    SchemaRegistryService,
    TopicManagerService,
    EventProcessorService,
    DeadLetterQueueService,
    EventStreamingGateway,
  ],
})
export class EventStreamingModule {}
