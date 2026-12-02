import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { EventSourcingService } from './event-sourcing.service';
import { EventSourcingController } from './event-sourcing.controller';
import { StoredEvent } from './entities/stored-event.entity';
import { AggregateSnapshot } from './entities/aggregate-snapshot.entity';
import { ProjectionState } from './entities/projection-state.entity';
import { ReplayJob } from './entities/replay-job.entity';
import { Organization } from '../iam/entities/organization.entity';
import { User } from '../iam/entities/user.entity';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { DomainEventsModule } from '../events/domain-events.module';
import { IamModule } from '../iam/iam.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([StoredEvent, AggregateSnapshot, ProjectionState, ReplayJob, Organization, User]),
    AuditModule,
    ActivityModule,
    DomainEventsModule,
    forwardRef(() => IamModule),
    forwardRef(() => NotificationsModule),
  ],
  controllers: [EventSourcingController],
  providers: [EventSourcingService],
  exports: [EventSourcingService],
})
export class EventSourcingModule {}
