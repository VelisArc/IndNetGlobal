import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';

// Core services
import { AiAgentExecutionEngineService } from './services/ai-agent-execution-engine.service';
import { ExecutionOrchestratorService } from './services/execution-orchestrator.service';
import { WorkerPoolService } from './services/worker-pool.service';
import { ResourceAllocatorService } from './services/resource-allocator.service';
import { ExecutionSchedulerService } from './services/execution-scheduler.service';
import { MonitoringService } from './services/monitoring.service';

// Advanced ecosystem services - MISSING FUNCTIONS IMPLEMENTED
import { AgentVersionService } from './services/agent-version.service';
import { CheckpointService } from './services/checkpoint.service';
import { CostManagementService } from './services/cost-management.service';
import { StreamingService } from './services/streaming.service';
import { AgentTemplateService } from './services/agent-template.service';

// New ecosystem services
import { AgentLifecycleService } from './services/agent-lifecycle.service';
import { ExecutionNotifierService } from './services/execution-notifier.service';
import { ExecutionAnalyticsService } from './services/execution-analytics.service';
import { IntegrationManager } from './services/integration-manager.service';

// Controllers
import { AiAgentExecutionEngineController } from './controllers/ai-agent-execution-engine.controller';
import { AgentLifecycleController } from './controllers/agent-lifecycle.controller';
import { ExecutionAnalyticsController } from './controllers/execution-analytics.controller';
import { CostManagementController } from './controllers/cost-management.controller';
import { CheckpointController } from './controllers/checkpoint.controller';
import { ExecutionIntegrationController } from './controllers/integration.controller';
import { TemplatesController } from './controllers/templates.controller';
import { WorkerPoolController } from './controllers/worker-pool.controller';

// Export DTOs
export * from './dto';

// Entities
import { AiAgentExecution } from './entities/ai-agent-execution.entity';
import { ExecutionLog } from './entities/execution-log.entity';
import { ExecutionMetric } from './entities/execution-metric.entity';
import { WorkerNode } from './entities/worker-node.entity';
import { TaskQueue } from './entities/task-queue.entity';
import { ResourcePool } from './entities/resource-pool.entity';

// External dependencies
import { AiAgentMarketplaceModule } from '../ai-agent-marketplace';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';

@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AiAgentExecution,
      ExecutionLog,
      ExecutionMetric,
      WorkerNode,
      TaskQueue,
      ResourcePool,
    ]),
    ScheduleModule.forRoot(),
    EventEmitterModule.forRoot(),
    HttpModule,
    ConfigModule,
    AiAgentMarketplaceModule,
    AuditModule,
    NotificationsModule,
  ],
  controllers: [
    AiAgentExecutionEngineController,
    AgentLifecycleController,
    ExecutionAnalyticsController,
    CostManagementController,
    CheckpointController,
    ExecutionIntegrationController,
    TemplatesController,
    WorkerPoolController,
  ],
  providers: [
    AiAgentExecutionEngineService,
    ExecutionOrchestratorService,
    WorkerPoolService,
    ResourceAllocatorService,
    ExecutionSchedulerService,
    MonitoringService,
    AgentVersionService,
    CheckpointService,
    CostManagementService,
    StreamingService,
    AgentTemplateService,
    AgentLifecycleService,
    ExecutionNotifierService,
    ExecutionAnalyticsService,
    IntegrationManager,
  ],
  exports: [
    AiAgentExecutionEngineService,
    ExecutionOrchestratorService,
    WorkerPoolService,
    ResourceAllocatorService,
    ExecutionSchedulerService,
    MonitoringService,
    AgentVersionService,
    CheckpointService,
    CostManagementService,
    StreamingService,
    AgentTemplateService,
    AgentLifecycleService,
    ExecutionNotifierService,
    ExecutionAnalyticsService,
    IntegrationManager,
    TypeOrmModule,
  ],
})
export class AiAgentExecutionEngineModule {}
