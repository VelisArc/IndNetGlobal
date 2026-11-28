export { StreamingAnalyticsModule } from './streaming-analytics.module';
export { StreamingAnalyticsService } from './services/streaming-analytics.service';
export { StreamingAnalyticsController } from './streaming-analytics.controller';

export {
  StreamSource,
  StreamProcessor,
  StreamAlert,
  StreamAlertRule,
  StreamDashboard,
  StreamSourceType,
  StreamStatus,
  ProcessingMode,
  WindowType,
  AggregationType,
  PatternType,
  AlertSeverity,
  AlertStatus,
} from './entities/streaming-analytics.entity';
export type {
  StreamSourceDTO,
  StreamProcessorDTO,
  StreamAlertRuleDTO,
  StreamDashboardDTO,
  StreamQueryDTO,
  PatternDefinition,
  PatternNode,
} from './entities/streaming-analytics.entity';
