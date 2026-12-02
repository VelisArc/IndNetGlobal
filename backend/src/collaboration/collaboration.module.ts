import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CollaborationService } from './collaboration.service';
import { CollaborationController } from './collaboration.controller';
import { CollaborationWorkspace } from './entities/collaboration-workspace.entity';
import { CollaborationThread } from './entities/collaboration-thread.entity';
import { CollaborationMessage } from './entities/collaboration-message.entity';
import { AuditModule } from '../audit/audit.module';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [
    AuditModule,
    IamModule,
    TypeOrmModule.forFeature([CollaborationWorkspace, CollaborationThread, CollaborationMessage]),
  ],
  controllers: [CollaborationController],
  providers: [CollaborationService],
  exports: [CollaborationService],
})
export class CollaborationModule {}