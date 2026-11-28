import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { AiAgentsService } from './ai-agents.service';
import { AiAgentsController } from './ai-agents.controller';
import { AgentOrchestratorService } from './agent-orchestrator.service';
import { AgentRegistryService } from './agent-registry.service';
import { AgentMemoryService } from './agent-memory.service';
import { AgentToolsService } from './agent-tools.service';
import { AgentCommunicationService } from './agent-communication.service';
import { AgentMonitoringService } from './agent-monitoring.service';
import { AgentMarketplaceService } from './agent-marketplace.service';
import { AgentCommunicationGateway } from './agent-communication.gateway';
import { CircuitBreakerService } from './circuit-breaker.service';
import { RateLimiterService } from './rate-limiter.service';
import {
  Agent,
  AgentExecution,
  AgentStep,
  AgentTemplate,
  AgentTool,
  AgentMemory,
  AgentMessage,
  AgentWorkflow,
  AgentWorkflowStep,
  AgentMarketplaceListing,
  AgentToolExecution,
  AgentConversationEntity,
} from './entities';
import { AuthModule } from '../auth/auth.module';
import { IamModule } from '../iam/iam.module';
import { PlatformFlagsModule } from '../platform-flags/platform-flags.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';
import { AiMlModule } from '../ai-ml/ai-ml.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Agent,
      AgentExecution,
      AgentStep,
      AgentTemplate,
      AgentTool,
      AgentMemory,
      AgentMessage,
      AgentWorkflow,
      AgentWorkflowStep,
      AgentMarketplaceListing,
      AgentToolExecution,
      AgentConversationEntity,
    ]),
    ConfigModule,
    AuthModule,
    IamModule,
    PlatformFlagsModule,
    NotificationsModule,
    AuditModule,
    AiMlModule,
  ],
  controllers: [AiAgentsController],
  providers: [
    AiAgentsService,
    AgentOrchestratorService,
    AgentRegistryService,
    AgentMemoryService,
    AgentToolsService,
    AgentCommunicationService,
    AgentMonitoringService,
    AgentMarketplaceService,
    AgentCommunicationGateway,
    CircuitBreakerService,
    RateLimiterService,
  ],
  exports: [
    AiAgentsService,
    AgentOrchestratorService,
    AgentRegistryService,
    AgentMemoryService,
    AgentToolsService,
    AgentCommunicationService,
    AgentMonitoringService,
    AgentMarketplaceService,
  ],
})
export class AiAgentsModule {}
