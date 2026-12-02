/**
 * Test file to verify entity exports resolve correctly
 * Run with: npx ts-node -r tsconfig-paths/register test-entity-exports.ts
 */

// Test Advanced Analytics Platform exports
import {
  AnalyticsDataset,
  AnalyticsQuery,
  QueryStatus,
  VisualizationType,
  DatasetType,
  ChartType,
  AlertCondition,
  AlertSeverity,
  DataSourceType,
  AnalyticsDataSource,
  AnalyticsDashboard,
  AnalyticsReport,
  AnalyticsPlatform,
  PredictiveModel,
  Prediction,
} from './src/advanced-analytics-platform/entities';

// Test AI Agent Execution Engine exports
import {
  AiAgentExecution,
  ExecutionStatus,
  ExecutionTrigger,
  WorkerNode,
  TaskQueue,
  ResourcePool,
  ExecutionLog,
  ExecutionMetric,
} from './src/ai-agent-execution-engine/entities';

// Test DTOs
import {
  ExecuteExecutionDto,
  ExecutionStatusType,
  WorkerStatusType,
} from './src/ai-agent-execution-engine/dto';

// Test index exports
import { AdvancedAnalyticsPlatformModule } from './src/advanced-analytics-platform';
import { AiAgentExecutionEngineModule } from './src/ai-agent-execution-engine';

console.log('✅ All entity exports resolved successfully');
console.log('✅ AI Agent Execution Engine exports resolved');
console.log('✅ DTO imports working');
console.log('✅ Module imports working');