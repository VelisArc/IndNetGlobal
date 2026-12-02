// Canonical per-entity files. `export *` barrels the unique entities; the few
// names that appear in more than one file are re-exported explicitly so the
// ambiguity is resolved deterministically instead of being a TS2308 error.
export * from './analytics-platform.entity';
export * from './analytics-dashboard.entity';
export * from './analytics-widget.entity';
export * from './analytics-metric.entity';
export * from './analytics-metric-value.entity';
export * from './analytics-report-schedule.entity';
export * from './advanced-analytics.entity';
export * from './analytics-intelligence.entity';
export * from './analytics-datasource.entity';
export * from './analytics-report.entity';

// Re-export AnalyticsDataset and related entities from advanced-analytics.entity.ts
// This ensures all analytics entities are properly exported for the service
export {
  AnalyticsDataset,
  AnalyticsDatasetMaterialization,
  AnalyticsChart,
  AnalyticsDashboardWidget,
  AnalyticsDashboardFavorite,
  AnalyticsReportRun,
  AnalyticsAlert,
  AnalyticsAlertNotification,
  AnalyticsNLQuery,
  AnalyticsMLModel,
  AnalyticsSemanticLayer,
  DatasetType,
  ChartType,
  SharingPermission,
  AlertCondition,
  AlertSeverity,
} from './advanced-analytics.entity';

// Re-export from analytics-intelligence.entity.ts
export {
  AnalyticsQuery,
  QueryStatus,
  PredictiveModel,
  PredictiveModelType,
  PredictiveModelStatus,
  Prediction,
  PredictionStatus,
  AnalyticsScheduledReport,
  AnalyticsAlertHistory,
  AnalyticsDataLineage,
  AnalyticsUsageAnalytics,
  AnalyticsAnnotation,
  AnalyticsDashboardVersion,
  VisualizationType,
} from './analytics-intelligence.entity';
export type {
  TrainingConfig,
  ForecastConfig,
  ForecastResult,
  AnomalyDetectionConfig,
  AnomalyResult,
  ScenarioAnalysisConfig,
  ScenarioResult,
  ScenarioResponse,
  FeatureImportance,
  ModelExplanation,
} from './analytics-intelligence.entity';

// Re-export core entities with explicit naming to resolve ambiguities
export {
  AnalyticsReport as AnalyticsReportEntity,
  ReportType,
  ReportStatus,
  ReportFormat,
} from './analytics-report.entity';

export {
  AnalyticsDataSource as AnalyticsDataSourceEntity,
  DataSourceType,
  DataSourceStatus,
} from './analytics-datasource.entity';

// Additional entity exports for comprehensive coverage
export { AnalyticsDashboard } from './analytics-dashboard.entity';
export { AnalyticsWidget } from './analytics-widget.entity';
export { AnalyticsMetric } from './analytics-metric.entity';
export { AnalyticsPlatform } from './analytics-platform.entity';
export { AnalyticsReportSchedule } from './analytics-report-schedule.entity';
