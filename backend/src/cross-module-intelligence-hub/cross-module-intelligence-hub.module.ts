import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { HttpModule } from '@nestjs/axios';
import { EventEmitterModule } from '@nestjs/event-emitter';

import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

import {
  CorrelationRule,
  CorrelationResult,
  IntelligenceInsight,
  InsightTemplate,
  CrossModuleQuery,
  QueryTemplate,
  KnowledgeGraph,
  GraphEntity,
  GraphRelationship,
  Signal,
  SignalRule,
} from './entities';

import { CrossModuleIntelligenceHubService } from './services/cross-module-intelligence-hub.service';
import { CrossModuleIntelligenceHubController } from './controllers/cross-module-intelligence-hub.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    HttpModule.register({ timeout: 30000, maxRedirects: 0 }),
    EventEmitterModule.forRoot(),
    TypeOrmModule.forFeature([
      CorrelationRule,
      CorrelationResult,
      IntelligenceInsight,
      InsightTemplate,
      CrossModuleQuery,
      QueryTemplate,
      KnowledgeGraph,
      GraphEntity,
      GraphRelationship,
      Signal,
      SignalRule,
    ]),
    AuditModule,
    NotificationsModule,
  ],
  controllers: [CrossModuleIntelligenceHubController],
  providers: [CrossModuleIntelligenceHubService],
  exports: [CrossModuleIntelligenceHubService],
})
export class CrossModuleIntelligenceHubModule {}