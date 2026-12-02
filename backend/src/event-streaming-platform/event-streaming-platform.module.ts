import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventStreamService } from './services/event-stream.service';
import { EventStreamController } from './controllers/event-stream.controller';
import { EventStream, EventStreamTopic, EventStreamSchema, EventStreamConsumerGroup, EventStreamConsumer, EventStreamConnector, EventStreamProcessingJob, EventStreamMessage } from './entities/event-stream.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      EventStream,
      EventStreamTopic,
      EventStreamSchema,
      EventStreamConsumerGroup,
      EventStreamConsumer,
      EventStreamConnector,
      EventStreamProcessingJob,
      EventStreamMessage,
    ]),
  ],
  controllers: [EventStreamController],
  providers: [EventStreamService],
  exports: [EventStreamService, TypeOrmModule],
})
export class EventStreamingPlatformModule {}
