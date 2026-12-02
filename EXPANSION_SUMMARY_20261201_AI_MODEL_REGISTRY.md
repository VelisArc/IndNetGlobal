# AI Model Registry - Complete Ecosystem Expansion

## Overview
This expansion cycle introduces a comprehensive **AI Model Registry** module that provides enterprise-grade model lifecycle management, governance, monitoring, and MLOps capabilities. The module is designed to be a central hub for all AI/ML model operations across the IndNetGlobal platform.

## New Backend Module: `ai-model-registry`

### Core Entities (7 entities)
1. **ModelEntity** - Main model registry with metadata, governance, documentation
2. **ModelVersionEntity** - Version management with training configs, metrics, lineage
3. **ModelArtifactEntity** - Artifact storage (weights, configs, tokenizers, datasets, etc.)
4. **ModelDeploymentEntity** - Multi-target deployments (K8s, serverless, cloud, edge)
5. **ModelMetricsEntity** - Time-series metrics with aggregation and alerting
6. **ModelExperimentEntity** - Experiment tracking (hyperparameter tuning, architecture search)
7. **ModelLineageEntity** - Full lineage graph (data, code, model, environment dependencies)

### Services (6 services)
1. **AiModelRegistryService** - Core CRUD, listing, metrics recording, lineage
2. **ModelValidationService** - 14 built-in validation rules (data quality, performance, fairness, security, privacy, compliance, operational)
3. **ModelPromotionService** - Multi-environment promotion with approval gates, canary deployments, auto-rollback
4. **ModelMonitoringService** - Real-time monitoring, drift detection, anomaly detection, health scoring
5. **ModelComparisonService** - Statistical model comparison (t-test, Mann-Whitney, bootstrap), benchmarking
6. **AbTestService** - A/B testing framework with auto-stop rules, segmentation, statistical significance
7. **ModelGovernanceService** - Policy enforcement, compliance frameworks (EU AI Act, GDPR, ISO 42001), model cards, risk assessment, audit trail

### Events
- ModelRegistryEventEmitter - Domain events for created, validated, deployed, promoted, drift detected, performance alerts, experiments, comparisons, A/B tests, governance checks

### API Controller
Full REST API with Swagger documentation covering all entities and operations.

## New Frontend Module: `ai-model-registry`

### Types (`types.ts`)
Complete TypeScript definitions for all entities, enums, DTOs, and response types.

### API Client (`api.ts`)
Full typed API client with:
- Model CRUD and listing with filters
- Version management
- Artifact upload/download
- Deployment lifecycle
- Metrics recording and querying
- Lineage graph retrieval
- Enum helpers for UI components

### React Query Hooks (`hooks.ts`)
Optimized hooks with caching:
- `useModels`, `useModel`, `useModelWithVersions`, `useModelSummary`
- `useVersions`, `useVersion`, `useCreateVersion`, `useUpdateVersionStatus`
- `useArtifacts`, `useUploadArtifact`, `useDeleteArtifact`
- `useDeployments`, `useDeployment`, `useCreateDeployment`, `useUpdateDeploymentStatus`
- `useMetrics`, `useAggregatedMetrics`, `useRecordMetrics`
- `useLineage`
- Utility hooks for enums and formatting

### Pages
1. **`/ai-model-registry`** - Main listing page with:
   - Summary cards (total models, production, deployments, drift)
   - Advanced filters (status, type, framework, visibility, search)
   - Sortable, paginated table with inline actions
   - Dropdown menus for version management, deployments, metrics, lineage

2. **`/ai-model-registry/create`** - Create model wizard with:
   - Basic info (name, type, framework, visibility)
   - Tags management
   - Metadata tabs (schemas, hyperparameters, resources, explainability, fairness)
   - Documentation (README, API docs)
   - Governance (approval, risk level, data classification, compliance checks)

3. **`/ai-model-registry/[id]`** - Model detail with tabs:
   - Overview (info, stats, resources, governance, explainability, fairness)
   - Versions (table with status, baseline/champion/challenger badges)
   - Deployments (table with target, strategy, status, endpoint links)
   - Metrics (placeholder for visualization)
   - Lineage (placeholder for graph)

## Integration
- Added to `backend/src/app.module.ts` imports and providers
- Exported from `frontend/src/lib/index.ts` as `aiModelRegistry` namespace
- Follows existing patterns for auth guards, organization context, audit logging

## Key Features

### Model Lifecycle Management
- Draft → Training → Validating → Staging → Production → Archived/Deprecated
- Version control with baseline, champion, challenger designations
- Parent-child version lineage tracking

### Multi-Environment Deployments
- Kubernetes, Docker, Serverless, Edge, Cloud Run, Lambda, Vertex AI, SageMaker, Azure ML
- Blue-green, canary, rolling, recreate, shadow, A/B test strategies
- Traffic splitting, health checks, autoscaling, monitoring configuration

### Comprehensive Validation (14 rules)
| Category | Rules |
|----------|-------|
| Data | Completeness, Consistency, Drift Detection |
| Model | Performance Thresholds, Fairness, Explainability, Robustness |
| Security | Security Scan, Privacy (membership/attribute inference) |
| Operational | Deployment Readiness, Resource Requirements, Monitoring Coverage |
| Compliance | Regulatory (GDPR, AI Act), Audit Trail |

### Promotion & A/B Testing
- Policy-driven multi-environment promotion
- Configurable approval gates per environment
- Canary deployments with auto-promote/rollback
- A/B tests with statistical significance, power analysis, auto-stop rules (significance, futility, harm, sample size, duration)

### Monitoring & Observability
- Real-time metric collection with configurable aggregation
- Alert rules with cooldown, multi-channel notifications
- Data drift detection (PSI, KS, Wasserstein distance)
- Prediction drift and concept drift detection
- Statistical anomaly detection
- Health scoring across 6 categories (performance, availability, drift, resource, data quality, security)

### Governance & Compliance
- Policy engine with advisory/blocking/audit modes
- 3 built-in frameworks: EU AI Act, GDPR, ISO 42001
- Automated model card generation (Markdown, HTML, JSON)
- Risk assessment with likelihood/impact matrix
- Complete audit trail
- Compliance evidence tracking

### Model Comparison & Benchmarking
- Statistical tests: t-test, Mann-Whitney U, Wilcoxon, Bootstrap
- Effect size calculation, confidence intervals
- Multi-model ranking with composite scores
- Benchmark against defined thresholds
- Automated recommendations with confidence levels

## Database Schema
All entities use UUID primary keys, proper indexes, foreign keys with cascade deletes, and JSONB columns for flexible metadata.

## Security
- Organization-scoped data access
- Role-based access control (admin, ml_engineer, data_scientist, viewer, devops, monitoring, compliance)
- Audit logging for all mutating operations
- Soft deletes for models

## Future Extensibility
The module is designed to integrate with:
- Feature stores (for data lineage)
- CI/CD pipelines (for automated promotion)
- Model serving infrastructure (KServe, Triton, BentoML)
- Experiment tracking (MLflow, Weights & Biases, Neptune)
- Data catalogs (for dataset lineage)
- Policy engines (OPA, Kyverno)