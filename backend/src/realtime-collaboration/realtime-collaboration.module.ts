import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

import { RealtimeCollaborationService } from './services/realtime-collaboration.service';
import { RealtimeCollaborationController } from './controllers/realtime-collaboration.controller';

import {
  CollaborationSession,
  CollaborationParticipant,
  CollaborationOperation,
  CollaborationComment,
  CollaborationPresenceEvent,
  CollaborationVersion,
  CollaborationWhiteboard,
  CollaborationChatMessage,
} from './entities/realtime-collaboration.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CollaborationSession,
      CollaborationParticipant,
      CollaborationOperation,
      CollaborationComment,
      CollaborationPresenceEvent,
      CollaborationVersion,
      CollaborationWhiteboard,
      CollaborationChatMessage,
    ]),
    ScheduleModule.forRoot(),
  ],
  controllers: [RealtimeCollaborationController],
  providers: [RealtimeCollaborationService],
  exports: [RealtimeCollaborationService],
})
export class RealtimeCollaborationModule {}