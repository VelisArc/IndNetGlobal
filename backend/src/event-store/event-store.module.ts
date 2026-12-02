import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventStoreService } from './event-store.service';
import { EventStoreController } from './event-store.controller';
import { EventStoreEvent } from './entities/event-store-event.entity';
import { EventStoreSnapshot } from './entities/snapshot.entity';
import { EventStoreProjection } from './entities/projection.entity';
import { EventStoreSubscription } from './entities/subscription.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    TypeOrmModule.forFeature([
      EventStoreEvent,
      EventStoreSnapshot,
      EventStoreProjection,
      EventStoreSubscription,
    ]),
  ],
  controllers: [EventStoreController],
  providers: [EventStoreService],
  exports: [EventStoreService],
})
export class EventStoreModule {}
