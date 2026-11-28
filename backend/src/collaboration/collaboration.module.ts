import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CollaborationController } from './collaboration.controller';
import { DocumentService } from './document.service';
import { PresenceService } from './presence.service';
import { OperationalTransformService } from './operational-transform.service';
import { CRDTService } from './crdt.service';
import { CollaborationGateway } from './collaboration.gateway';
import { CollaborationSessionScopeGuard } from './collaboration-session-scope.guard';
import {
  CollaborationSession,
  CollaborationParticipant,
  DocumentOperation,
  DocumentSnapshot,
  CursorPosition,
  SelectionRange,
  Comment,
  CommentThread,
  DocumentPermission,
} from './entities';
import { DocumentModule } from '../document/document.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { ActivityModule } from '../activity/activity.module';
import { BlockchainModule } from '../blockchain/blockchain.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CollaborationSession,
      CollaborationParticipant,
      DocumentOperation,
      DocumentSnapshot,
      CursorPosition,
      SelectionRange,
      Comment,
      CommentThread,
      DocumentPermission,
    ]),
    DocumentModule,
    NotificationsModule,
    AuditModule,
    ActivityModule,
    BlockchainModule,
  ],
  controllers: [CollaborationController],
  providers: [
    DocumentService,
    PresenceService,
    OperationalTransformService,
    CRDTService,
    CollaborationGateway,
    CollaborationSessionScopeGuard,
  ],
  exports: [
    DocumentService,
    PresenceService,
    OperationalTransformService,
    CRDTService,
    CollaborationGateway,
  ],
})
export class CollaborationModule {}
