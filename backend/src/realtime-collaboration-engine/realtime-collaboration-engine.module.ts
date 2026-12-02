import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RealtimeCollaborationEngineController } from './realtime-collaboration-engine.controller';
import { RealtimeCollaborationEngineService } from './realtime-collaboration-engine.service';
import { RealtimeCollaborationEngineGateway } from './realtime-collaboration-engine.gateway';
import { CollaborationEntities } from './entities/realtime-collaboration.entity';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [
    TypeOrmModule.forFeature(CollaborationEntities),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [RealtimeCollaborationEngineController],
  providers: [RealtimeCollaborationEngineService, RealtimeCollaborationEngineGateway],
  exports: [RealtimeCollaborationEngineService, RealtimeCollaborationEngineGateway],
})
export class RealtimeCollaborationEngineModule {}