// Main module export
export { AiAgentExecutionEngineModule } from './ai-agent-execution-engine.module';

// Service exports
export { AiAgentExecutionEngineService } from './services/ai-agent-execution-engine.service';
export { ExecutionOrchestratorService } from './services/execution-orchestrator.service';
export { WorkerPoolService } from './services/worker-pool.service';
export { ResourceAllocatorService } from './services/resource-allocator.service';
export { ExecutionSchedulerService } from './services/execution-scheduler.service';
export { MonitoringService } from './services/monitoring.service';
export { AgentVersionService } from './services/agent-version.service';
export { CheckpointService } from './services/checkpoint.service';
export { CostManagementService } from './services/cost-management.service';
export { StreamingService } from './services/streaming.service';
export { AgentTemplateService } from './services/agent-template.service';
export type { TemplateCategory, TemplateStatus } from './services/agent-template.service';
export { AgentLifecycleService } from './services/agent-lifecycle.service';
export { ExecutionNotifierService } from './services/execution-notifier.service';
export { ExecutionAnalyticsService } from './services/execution-analytics.service';
export type { ExecutionSummary, CostAnalysis, PerformanceInsights } from './services/execution-analytics.service';
export { IntegrationManager } from './services/integration-manager.service';

// Entity exports
export * from './entities';

// DTO exports
export * from './dto';

// Controller exports
export { AiAgentExecutionEngineController } from './controllers/ai-agent-execution-engine.controller';
export { AgentLifecycleController } from './controllers/agent-lifecycle.controller';
export { ExecutionAnalyticsController } from './controllers/execution-analytics.controller';
export { CostManagementController } from './controllers/cost-management.controller';
export { CheckpointController } from './controllers/checkpoint.controller';
export { ExecutionIntegrationController } from './controllers/integration.controller';
export { TemplatesController } from './controllers/templates.controller';
export type { AgentTemplateResponse } from './controllers/templates.controller';

// Interface exports
export type {
  ExecutionResult,
  ExecutionResultStatus,
  ExecutionMetrics,
  ExecutionTrace,
  ExecutionStep,
  StepDuration,
  CheckpointMetadata,
  NotificationResult,
  ExecutionAudit,
  StreamingResult,
  ResultAggregation,
} from './interfaces/execution-result.interface';

export type {
  QueueType,
  QueueStrategy,
  QueueWorker,
  QueueTask,
  QueueMetrics,
  QueuePolicy,
  QueueConfiguration,
  QueueHealth,
} from './interfaces/execution-queue.interface';