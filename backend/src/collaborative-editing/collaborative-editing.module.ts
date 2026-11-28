import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CollaborativeEditingController } from './collaborative-editing.controller';
import { CollaborativeEditingService } from './collaborative-editing.service';
import { DocumentSessionService } from './services/document-session.service';
import { OperationalTransformService } from './services/operational-transform.service';
import { PresenceService } from './services/presence.service';
import { ConflictResolutionService } from './services/conflict-resolution.service';
import { CollaborativeDocumentEntity } from './entities/collaborative-document.entity';
import { DocumentSessionEntity } from './entities/document-session.entity';
import { DocumentOperationEntity } from './entities/document-operation.entity';
import { PresenceEntity } from './entities/presence.entity';
import { CommentEntity } from './entities/comment.entity';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      CollaborativeDocumentEntity,
      DocumentSessionEntity,
      DocumentOperationEntity,
      PresenceEntity,
      CommentEntity,
    ]),
  ],
  controllers: [CollaborativeEditingController],
  providers: [
    CollaborativeEditingService,
    DocumentSessionService,
    OperationalTransformService,
    PresenceService,
    ConflictResolutionService,
  ],
  exports: [
    CollaborativeEditingService,
    DocumentSessionService,
    OperationalTransformService,
    PresenceService,
    ConflictResolutionService,
  ],
})
export class CollaborativeEditingModule {}