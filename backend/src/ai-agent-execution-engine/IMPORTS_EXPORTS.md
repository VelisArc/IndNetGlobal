# AI Agent Execution Engine - Imports and Exports Reference

## Module Exports Configuration

### ai-agent-execution-engine.module.ts exports:
```typescript
exports: [
  AiAgentExecutionEngineService,
  ExecutionOrchestratorService,
  WorkerPoolService,
  ResourceAllocatorService,
  ExecutionSchedulerService,
  MonitoringService,
  AgentVersionService,        // ✅ NEW
  CheckpointService,          // ✅ NEW
  CostManagementService,      // ✅ NEW
  StreamingService,           // ✅ NEW
  AgentTemplateService,       // ✅ NEW
  AgentLifecycleService,      // ✅ EXISTING
  ExecutionNotifierService,   // ✅ EXISTING
  ExecutionAnalyticsService,  // ✅ EXISTING
  IntegrationManager,         // ✅ EXISTING
  TypeOrmModule,
],
```

## Available Services (Can be imported by other modules)

```typescript
// Version Management
import { AgentVersionService, AgentVersionStatus, AgentVersion } from './services/agent-version.service';

// Checkpoint System
import { CheckpointService, ExecutionCheckpoint } from './services/checkpoint.service';

// Cost Management
import { CostManagementService, CostMetric, CostBudget, CostReport } from './services/cost-management.service';

// Streaming
import { StreamingService, StreamingConfig, StreamMessage, ActiveStream } from './services/streaming.service';

// Agent Templates
import { AgentTemplateService, TemplateCategory, TemplateStatus, AgentTemplate } from './services/agent-template.service';

// Core Services (existing)
import { AiAgentExecutionEngineService } from './services/ai-agent-execution-engine.service';
import { ExecutionOrchestratorService } from './services/execution-orchestrator.service';
import { WorkerPoolService } from './services/worker-pool.service';
import { ResourceAllocatorService } from './services/resource-allocator.service';
import { ExecutionSchedulerService } from './services/execution-scheduler.service';
import { MonitoringService } from './services/monitoring.service';
import { AgentLifecycleService } from './services/agent-lifecycle.service';
import { ExecutionNotifierService } from './services/execution-notifier.service';
import { ExecutionAnalyticsService } from './services/execution-analytics.service';
import { IntegrationManager, IntegrationConfig } from './services/integration-manager.service';
```

## Available DTOs (Can be imported via index)

```typescript
// Export all DTOs
export * from './dto';

// Individual imports
import {
  LifecycleActionType,
  PauseExecutionDto,
  ResumeExecutionDto,
  TerminateExecutionDto,
  ScaleExecutionDto,
  AttachWorkersDto,
  BulkLifecycleDto,
  LifecycleHookDto,
  WebhookSubscriptionDto,
  AnalyticsFilterDto,
  ExecutionStatus,
} from './dto/lifecycle.dto';

import {
  SyncDirection,
  SyncStatus,
  SyncRunCreateDto,
  SyncRunUpdateDto,
} from './dto/sync-run.dto';

import {
  ExecuteExecutionDto,
  ExecutionTrigger,
} from './dto/execute-execution.dto';
```

## Available Entities (Can be imported via index)

```typescript
// Entity exports
export * from './entities';

// Individual imports
import {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
  ExecutionPriority,
} from './entities/ai-agent-execution.entity';

import { ExecutionLog } from './entities/execution-log.entity';
import { ExecutionMetric } from './entities/execution-metric.entity';
import { WorkerNode, WorkerStatus } from './entities/worker-node.entity';
import { TaskQueue } from './entities/task-queue.entity';
import { ResourcePool } from './entities/resource-pool.entity';
```

## Available Controllers

```typescript
// All controllers are registered in the module
import { AiAgentExecutionEngineController } from './controllers/ai-agent-execution-engine.controller';
import { AgentLifecycleController } from './controllers/agent-lifecycle.controller';
import { ExecutionAnalyticsController } from './controllers/execution-analytics.controller';
import { CostManagementController } from './controllers/cost-management.controller';
import { CheckpointController } from './controllers/checkpoint.controller';
import { IntegrationController } from './controllers/integration.controller';
import { TemplatesController } from './controllers/templates.controller';
```

## API Endpoint Reference

### Full URL Structure
```
https://your-api-domain.com/api/v1/ai-execution-engine/
```

### Endpoints by Controller

#### 1. AiAgentExecutionEngineController
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | /executions | List executions |
| GET | /executions/:id | Get execution |
| POST | /executions | Create execution |
| PUT | /executions/:id | Update execution |
| DELETE | /executions/:id | Cancel execution |
| POST | /executions/:id/pause | Pause execution |
| POST | /executions/:id/resume | Resume execution |
| POST | /executions/:id/terminate | Terminate execution |
| GET | /executions/:id/logs | Get execution logs |
| GET | /executions/:id/metrics | Get execution metrics |

#### 2. AgentLifecycleController
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | /lifecycle/versions | Create version |
| GET | /lifecycle/versions | List versions |
| GET | /lifecycle/versions/:id | Get version |
| PUT | /lifecycle/versions/:id/promote | Promote version |
| PUT | /lifecycle/versions/:id/deprecate | Deprecate version |
| DELETE | /lifecycle/versions/:id | Archive version |
| POST | /lifecycle/versions/:id/rollback | Rollback version |
| GET | /lifecycle/versions/:id/metrics | Version metrics |
| POST | /lifecycle/checkpoints | Create checkpoint |
| GET | /lifecycle/checkpoints/executions/:id | List checkpoints |
| POST | /lifecycle/checkpoints/executions/:id/restore | Restore from checkpoint |

#### 3. ExecutionAnalyticsController
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | /analytics/health/report | Health report |
| GET | /analytics/health/dashboard | Metrics dashboard |
| GET | /analytics/health/anomalies | Detect anomalies |
| GET | /analytics/queues/stats | Queue statistics |
| GET | /analytics/workers/stats | Worker pool stats |
| GET | /analytics/workers/utilization | Cluster utilization |
| GET | /analytics/executions/:id/health | Execution health |
| POST | /analytics/export/executions | Export executions |

#### 4. CostManagementController
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | /cost/report | Cost report |
| GET | /cost/current | Current cost |
| GET | /cost/budget | Check budget |
| POST | /cost/budget | Set budget |
| POST | /cost/executions/:id/cost | Calculate cost |

#### 5. CheckpointController
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | /checkpoints/executions/:id | Create checkpoint |
| GET | /checkpoints/executions/:id | List checkpoints |
| GET | /checkpoints/executions/:id/checkpoints/:checkpointId | Get checkpoint |
| DELETE | /checkpoints/executions/:id/checkpoints/:checkpointId | Delete checkpoint |
| POST | /checkpoints/executions/:id/checkpoints/restore | Restore from checkpoint |
| POST | /checkpoints/executions/:id/checkpoints/clear | Clear checkpoints |

#### 6. IntegrationController
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | /integrations/executions/:id/webhook | Execute webhook |
| POST | /integrations/executions/:id/integrate | Execute integration |
| POST | /integrations/executions/:id/integrate/async | Create async task |
| POST | /integrations/executions/:id/events/publish | Publish to event bus |
| GET | /integrations/executions/:id/integrations/status | Get integration status |

#### 7. TemplatesController
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | /templates | Create template |
| GET | /templates | List templates |
| GET | /templates/suggestions?useCase=X | Get suggestions |
| GET | /templates/:id | Get template |
| PUT | /templates/:id | Update template |
| DELETE | /templates/:id | Archive template |
| POST | /templates/:id/activate | Activate template |
| POST | /templates/:id/deprecate | Deprecate template |
| POST | /templates/:id/instantiate | Instantiate template |
| GET | /templates/:id/code | Generate code |

## Authentication and Authorization

All endpoints require JWT authentication via Bearer token:
```
Authorization: Bearer <jwt-token>
```

### Role Requirements:
- `admin` - Full access to all endpoints
- `owner` - Full access to all endpoints
- `developer` - Development endpoints (create, update, delete)
- `operator` - Operational endpoints (pause, resume, terminate, cost)
- `viewer` - Read-only access to most endpoints

## WebSocket Streaming Endpoint

### Real-time Streaming
```
ws://localhost:3101/api/v1/ai-execution-stream/{stream_id}
```

### Stream Messages
```typescript
{
  type: 'progress' | 'output' | 'log' | 'error' | 'complete',
  data: any,
  timestamp: Date,
  execution_id?: string,
  chunk_id?: string,
}
```

## Environment Variables

Required for new services:
```bash
# Cost tracking
BASE_COMPUTE_RATE=0.0001
DEFAULT_MEMORY_MB=512
DEFAULT_TIMEOUT_SECONDS=300

# Checkpoint settings
CHECKPOINT_INTERVAL_MS=30000

# Streaming
WS_URL=ws://localhost:3101
STREAM_CLEANUP_INTERVAL=1800000

# Budget
DEFAULT_DAILY_BUDGET_USD=10000
```