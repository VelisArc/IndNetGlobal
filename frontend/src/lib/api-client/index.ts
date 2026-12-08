export { APIClient, createAPIClient } from './client';
export type { APIError, PaginatedResponse, APIClientConfig } from './client';

// Export advanced module API clients
export { ControlTowerAPI, controlTowerAPI } from './control-tower';
export { AIDecisionIntelligenceAPI, aiDecisionIntelligenceAPI } from './ai-decision-intelligence';
export { RiskRadarAPI, riskRadarAPI } from './risk-radar';
export { intelligenceHubApi, IntelligenceHubApiClient, IntelligenceHubApiClient as IntelligenceHubAPI } from './intelligence-hub';
export type {
  IntelligenceModule,
  Insight,
  CorrelationRule,
  DecisionRecord,
  ExecutiveBriefing,
  PredictiveScenario,
  AnomalyAlert,
  AggregatedIntelligence,
} from './intelligence-hub';

export { ThirdPartyRiskAPI, thirdPartyRiskAPI, getThirdPartyRiskAPI } from './third-party-risk';
export type {
  ThirdParty,
  Assessment,
  MonitoringEvent,
  Remediation,
  TPRMDashboard,
  ThirdPartyFilters,
  CreateThirdPartyDto,
  UpdateThirdPartyDto,
  CreateAssessmentDto,
  CreateMonitoringEventDto,
  CreateRemediationDto,
} from './third-party-risk';

export {
  BusinessContinuityAPI,
  businessContinuityAPI,
  getBusinessContinuityAPI,
  BCM_PLAN_STATUSES,
  BCM_CRITICALITIES,
  BCM_EXERCISE_TYPES,
  BCM_EXERCISE_STATUSES,
  BCM_INCIDENT_SEVERITIES,
  BCM_INCIDENT_STATUSES,
} from './business-continuity';
export type {
  BcmPlanStatus,
  BcmCriticality,
  BcmExerciseType,
  BcmExerciseStatus,
  BcmIncidentSeverity,
  BcmIncidentStatus,
  BcmPlan,
  BcmPlanDetail,
  BcmImpactAnalysis,
  BcmExercise,
  BcmIncident,
  BcmList,
  BcmOverdueResult,
  BcmSummary,
  BCMDashboard,
  ListBcmPlansDto,
  CreateBcmPlanDto,
  UpdateBcmPlanDto,
  CreateBcmImpactAnalysisDto,
  UpdateBcmImpactAnalysisDto,
  CreateBcmExerciseDto,
  CompleteBcmExerciseDto,
  CreateBcmIncidentDto,
  UpdateBcmIncidentDto,
  ResolveBcmIncidentDto,
} from './business-continuity';

// Payroll (legacy tax-slab client)
export { PayrollAPI, payrollAPI, getPayrollAPI } from './payroll';
export type {
  PayrollRun as LegacyPayrollRun,
  PayrollPayslip,
  PayrollAdjustment,
  PayrollTaxSlab,
  PayrollSummary as LegacyPayrollSummary,
  RunComparison,
  EmployeePayslipHistory,
  CreatePayrollRunDto as LegacyCreatePayrollRunDto,
  UpdatePayrollRunDto as LegacyUpdatePayrollRunDto,
  GeneratePayslipsDto,
  MarkRunPaidDto,
  CreatePayrollAdjustmentDto,
  CreateTaxSlabDto,
  UpdateTaxSlabDto,
} from './payroll';

// Payroll Management (runs, payslips, adjustments, tax slabs)
export { PayrollManagementAPI, payrollManagementAPI, getPayrollManagementAPI } from './payroll-mgmt';
export type {
  PayFrequency,
  PayrollRunStatus,
  PayslipStatus,
  AdjustmentType,
  AdjustmentStatus,
  PayrollRun,
  PayrollPayslip as MgmtPayrollPayslip,
  PayrollAdjustment as MgmtPayrollAdjustment,
  TaxSlab,
  PayrollTaxSlab as MgmtPayrollTaxSlab,
  PayrollRunDetail,
  PayrollSummary,
  CreatePayrollRunDto,
  UpdatePayrollRunDto,
  ListPayrollRunsDto,
  PayrollEmployeeInputDto,
  GeneratePayslipsDto as MgmtGeneratePayslipsDto,
  MarkPaidDto,
  CreateAdjustmentDto,
  CreateTaxSlabDto as MgmtCreateTaxSlabDto,
  UpdateTaxSlabDto as MgmtUpdateTaxSlabDto,
  Payroll,
  PayrollComponent,
  EmployeePayrollProfile,
  PayrollDashboard,
  CreatePayrollDto,
  UpdatePayrollDto,
  CreatePayrollComponentDto,
  UpdatePayrollComponentDto,
  CreateEmployeePayrollProfileDto,
  UpdateEmployeePayrollProfileDto,
} from './payroll-mgmt';

export { FpnaAPI, fpnaAPI, getFpnaAPI, FPNA_PLAN_TRANSITIONS } from './fpna';
export type {
  FpnaPlanType,
  FpnaPlanStatus,
  FpnaCategory,
  VarianceStatus,
  FpnaScenarioType,
  VarianceAlertSeverity,
  VarianceAlertStatus,
  FpnaPlan,
  FpnaPlanDetail,
  FpnaBudgetLine,
  FpnaScenario,
  FpnaVarianceAlert,
  FpnaSummary,
  CostCenterStat,
  ScenarioProjection,
  RollingForecastResult,
  PlanComparisonEntry,
  PlanComparison,
  CreatePlanDto as FpnaCreatePlanDto,
  UpdatePlanDto as FpnaUpdatePlanDto,
  TransitionStatusDto,
  CreateBudgetLineDto,
  BulkCreateBudgetLinesDto,
  UpdateBudgetLineDto,
  ActualsLineDto,
  UpdateActualsDto,
  CreateScenarioDto,
  UpdateScenarioDto,
  RollingForecastDto,
  ListPlansDto,
  ListBudgetLinesDto,
  ListAlertsDto,
  CompareScenariosDto,
  CreateVarianceAlertDto,
} from './fpna';

export { CloudFinopsAPI, cloudFinopsAPI, getCloudFinopsAPI } from './cloud-finops';
export type {
  CloudProvider,
  CloudEnvironment,
  CloudBudgetScope,
  CloudBudgetPeriod,
  CloudBudgetStatus,
  OptimizationType,
  OptimizationConfidence,
  OptimizationEffort,
  OptimizationStatus,
  CommitmentType,
  CommitmentTerm,
  CommitmentStatus,
  AllocationDimension,
  CloudCostRecord,
  CloudBudget,
  OptimizationRecommendation,
  CloudCommitment,
  CostSummary,
  CloudCostList,
  IngestCostsResult,
  DetectAnomaliesResult,
  CostAnomalyList,
  CloudBudgetList,
  BudgetAlert,
  BudgetAlertList,
  RecommendationList,
  CommitmentList,
  AllocationEntry,
  CostAllocation,
  ForecastPoint as CloudForecastPoint,
  CloudForecast,
  CreateCostRecordDto,
  BulkCreateCostRecordsDto,
  CostFilters,
  CreateBudgetDto,
  UpdateBudgetDto,
  CreateRecommendationDto,
  UpdateRecommendationDto,
  CreateCommitmentDto,
  UpdateCommitmentDto,
  ListRecommendationsDto,
  ForecastQueryDto,
} from './cloud-finops';
export { ALLOCATION_DIMENSIONS } from './cloud-finops';

export { AiRedTeamingAPI, aiRedTeamingAPI, getAiRedTeamingAPI } from './ai-red-teaming';
export type {
  RedTeamCampaignStatus,
  RedTeamMethodology,
  SafetyGrade,
  AttackCategory,
  AttackSeverity,
  AttackStatus,
  FindingStatus,
  FindingCategory,
  AiRedTeamCampaign,
  RedTeamAttack,
  AiRedTeamFinding,
  SafetyBaseline,
  CampaignResponse,
  CampaignStats,
  CategoryBreakdownRow,
  BaselineComparison,
  CreateCampaignDto,
  UpdateCampaignDto,
  ListCampaignsDto,
  CreateAttackDto,
  CreateFindingDto,
  UpdateFindingDto,
  CaptureBaselineDto,
} from './ai-red-teaming';

export { DataProductMarketplaceAPI, dataProductMarketplaceAPI, getDataProductMarketplaceAPI } from './data-product-marketplace';
export type {
  DataProductStatus,
  DataProductDomain,
  DataProductFormat,
  DataSensitivity,
  DataPriceModel,
  DataSubscriptionStatus,
  DataAccessLevel,
  DataQualityMetricType,
  DataQualityStatus,
  DataReviewStatus,
  DataProduct,
  DataSubscription,
  DataProductSubscription,
  DataQualityMetric,
  DataProductReview,
  DataProductResponse,
  DataProductDetail,
  CatalogItem,
  MarketplaceStats,
  RecordUsageResult,
  RecordMetricResult,
  QualityScoreResult,
  CreateDataProductDto,
  UpdateDataProductDto,
  ListDataProductsDto,
  RequestSubscriptionDto,
  UpdateSubscriptionDto,
  RecordQualityMetricDto,
  AddReviewDto,
  RecordUsageDto,
} from './data-product-marketplace';

// Export types
export type {
  Shipment,
  ShipmentAlert,
  Milestone,
  ShipmentDocument,
  RiskAssessment,
  RiskFactor,
  KPIMetrics,
  CarrierPerformance,
  LanePerformance,
  NetworkNode,
  WeatherAlert,
  CustomsAlert,
  ControlTowerFilters,
} from './control-tower';

export type {
  DecisionInsight,
  ModelPerformance,
  DecisionRequest,
  AlternativeOption,
  AIInsightRequest,
  AIInsightResponse,
  ModelExecutionResult,
} from './ai-decision-intelligence';

export type {
  RiskEvent,
  RiskTimeline,
  EarlyWarning,
  RiskCategory,
  Indicator,
  RiskMetric,
  Threat,
  RiskDashboardData,
  RiskFilters,
} from './risk-radar';

export type {
  DecisionInsight as AIDecisionInsight,
  ModelPerformance as AIModelPerformance,
  DecisionRequest as AIRequest,
} from './ai-decision-intelligence';

export type {
  RiskEvent as RadarRiskEvent,
  EarlyWarning as RadarEarlyWarning,
  RiskCategory as RadarRiskCategory,
} from './risk-radar';

export { sloReliabilityAPI } from './slo-reliability';
export type {
  SLOType,
  SLOStatus,
  ErrorBudgetPolicy,
  ComplianceStatus,
  SLORecord,
  SLOMeasurementRecord,
  SLOStats,
  CreateSLOPayload,
  RecordMeasurementPayload,
} from './slo-reliability';

export {
  CalibrationAPI,
  calibrationAPI,
  getCalibrationAPI,
  CAL_INSTRUMENT_CATEGORIES,
  CAL_INSTRUMENT_STATUSES,
  CAL_EVENT_TYPES,
  CAL_EVENT_RESULTS,
  CAL_RISK_CLASSES,
  CAL_OOT_STATUSES,
} from './calibration';
export type {
  CalInstrumentCategory,
  CalInstrumentStatus,
  CalEventType,
  CalEventResult,
  CalRiskClass,
  CalOotStatus,
  CalDueStatus,
  CalPoint,
  CalInstrument,
  CalEvent,
  CalOotAssessment,
  CalSummaryResponse,
  CalInstrumentDetail,
  CreateCalInstrumentDto,
  RecordCalEventDto,
  ReviewOotAssessmentDto,
} from './calibration';

export {
  SloReliabilityPlatformAPI,
  sloReliabilityPlatformAPI,
  getSloReliabilityPlatformAPI,
  SLO_TYPES,
  SLO_STATUSES,
  ERROR_BUDGET_POLICIES,
} from './slo-reliability-platform';
export type {
  SloType,
  SloStatus,
  ErrorBudgetPolicyType,
  SloComplianceStatus,
  ServiceLevelObjective,
  SloMeasurement,
  SloStats,
  CreateSloDto,
  RecordSloMeasurementDto,
} from './slo-reliability-platform';

export {
  PredictiveIntelligenceAPIClient,
  predictiveIntelligenceAPI,
} from './predictive-intelligence';
export type {
  PredictiveModelRecord,
  PredictiveForecastRecord,
  PredictiveScenarioRecord,
  CreatePredictiveModelPayload,
  GenerateForecastPayload,
} from './predictive-intelligence';
