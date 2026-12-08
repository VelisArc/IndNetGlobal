# EXPANSION CYCLE 2026-12-07 — AI/ML Advanced Capabilities

## Overview
This expansion cycle adds three major AI/ML advanced capability modules to the IndNetGlobal platform:

1. **AutoML Module** - Automated Machine Learning platform for experiment management, hyperparameter optimization, and model selection
2. **ML Explainability Module** - Comprehensive model interpretability with SHAP, LIME, PDP, ICE, counterfactuals, and more
3. **AI Business Rules Engine** - Natural language to executable business rules with AI-powered compilation

---

## 1. AutoML Module (`backend/src/automl/`)

### Purpose
Full-featured Automated Machine Learning platform supporting the complete ML lifecycle from experiment creation to model deployment.

### Core Entities
- **AutoMLExperiment** - ML experiments with configurable search spaces, frameworks, and optimization metrics
- **AutoMLTrial** - Individual trial runs with hyperparameters, metrics, and artifacts
- **AutoMLModel** - Trained models with versioning, staging (dev/staging/prod), and deployment tracking

### Supported Task Types
- Classification (binary, multi-class)
- Regression
- Time Series Forecasting
- NLP Classification & NER
- Image Classification & Object Detection
- Anomaly Detection
- Recommendation
- Clustering

### Supported Frameworks
- Auto-sklearn
- H2O AutoML
- TPOT
- AutoKeras
- FLAML
- Optuna
- Ray Tune
- Custom

### Key Features
- **Experiment Management**: Create, start, pause, cancel experiments with full lifecycle tracking
- **Hyperparameter Optimization**: Bayesian optimization (TPE), random search, grid search with pruning (Median, Hyperband)
- **Multi-framework Support**: Pluggable framework architecture
- **Resource Management**: CPU/GPU/memory/disk constraints with concurrent trial limiting
- **Leaderboard & Best Trial Tracking**: Real-time leaderboard with customizable metrics
- **Model Registry Integration**: Seamless promotion from trial to registered model
- **Model Deployment**: Stage-based deployment (development → staging → production) with A/B testing support
- **Explainability Integration**: Built-in SHAP, LIME, permutation importance generation
- **Automatic Cleanup**: Cron-based stale experiment detection

### API Endpoints
```
POST   /automl/experiments              - Create experiment
GET    /automl/experiments              - List experiments
GET    /automl/experiments/stats        - Organization statistics
GET    /automl/experiments/:id          - Get experiment
PUT    /automl/experiments/:id          - Update experiment
DELETE /automl/experiments/:id          - Delete experiment
POST   /automl/experiments/:id/start    - Start experiment
POST   /automl/experiments/:id/pause    - Pause experiment
POST   /automl/experiments/:id/cancel   - Cancel experiment
GET    /automl/experiments/:id/trials   - List trials
GET    /automl/experiments/:id/trials/best - Get best trial
GET    /automl/experiments/:id/leaderboard - Get leaderboard
GET    /automl/trials/:id               - Get trial
POST   /automl/experiments/:experimentId/models - Create model from trial
GET    /automl/models                   - List models
GET    /automl/models/:id               - Get model
POST   /automl/models/:id/promote       - Promote model stage
POST   /automl/models/:id/deploy        - Deploy model
POST   /automl/models/:id/archive       - Archive model
POST   /automl/models/explainability    - Generate explainability report
POST   /automl/models/compare           - Compare models
```

---

## 2. ML Explainability Module (`backend/src/ml-explainability/`)

### Purpose
Production-grade model interpretability and explainability supporting 12+ explanation methods for global, local, and cohort-level analysis.

### Core Entity
- **ExplainabilityReport** - Stores explanation results with full visualization data

### Supported Methods
| Method | Scope | Use Case |
|--------|-------|----------|
| **SHAP** | Global/Local | Feature importance with game-theoretic guarantees |
| **LIME** | Local | Local surrogate explanations |
| **Permutation Importance** | Global | Model-agnostic feature importance |
| **PDP (Partial Dependence Plots)** | Global | Feature effect visualization |
| **ICE (Individual Conditional Expectation)** | Local | Instance-level feature effects |
| **Anchors** | Local | High-precision rule-based explanations |
| **Counterfactuals** | Local | "What would need to change" explanations |
| **Integrated Gradients** | Local | Gradient-based attribution for deep learning |
| **DeepLIFT** | Local | Backpropagation-based attribution |
| **GradientSHAP** | Local | SHAP for gradient-based models |
| **Feature Interactions** | Global | Pairwise feature interaction detection |
| **Decision Tree Surrogate** | Global | Interpretable model approximation |

### Key Features
- **Batch Explanation**: Generate multiple explanation types in one request
- **Model Comparison**: Align and compare explanations across multiple models
- **Feature Interaction Analysis**: H-statistic based interaction detection
- **Counterfactual Generation**: Actionable "how to change outcome" explanations
- **What-If Analysis**: Feature perturbation impact analysis
- **Visualization Config**: Ready-to-plot data for frontend charts
- **Async Processing**: Non-blocking explanation generation with status tracking
- **Report Aggregation**: Cross-report feature importance aggregation

### API Endpoints
```
POST   /ml-explainability/explain              - Generate single explanation
POST   /ml-explainability/explain/batch        - Generate batch explanations
POST   /ml-explainability/compare              - Compare models
POST   /ml-explainability/feature-interactions - Analyze feature interactions
POST   /ml-explainability/counterfactuals      - Generate counterfactuals
POST   /ml-explainability/what-if              - What-if analysis
GET    /ml-explainability/reports              - List reports
GET    /ml-explainability/reports/:id          - Get report
GET    /ml-explainability/models/:modelId/summary - Model explainability summary
```

---

## 3. AI Business Rules Engine (`backend/src/ai-business-rules/`)

### Purpose
Natural language business rule authoring with AI-powered compilation to executable code, supporting complex rule sets, templates, and versioning.

### Core Entities
- **BusinessRule** - Individual rules with natural language description, compiled AST, and execution tracking
- **BusinessRuleExecution** - Full audit trail of rule executions with input/output/context
- **BusinessRuleTemplate** - Reusable rule patterns with parameter schemas
- **BusinessRuleSet** - Ordered rule collections with conflict resolution

### Rule Types
- Validation
- Transformation
- Routing
- Calculation
- Approval/Rejection
- Notification
- Enforcement
- Compliance
- Pricing/Discount
- Allocation
- Scheduling
- Custom

### Supported Languages
- **Natural Language** (Primary) - Business users write rules in plain English
- DSL (Domain Specific Language)
- JavaScript
- Python
- SQL
- DMN (Decision Model and Notation)
- Drools
- JSON Logic

### Key Features
- **Natural Language Processing**: AI extracts intent, entities, conditions, and actions from plain English
- **AI Code Generation**: Compiles natural language to executable JavaScript/TypeScript
- **Rule Templates**: Parameterized templates for common patterns (e.g., "If amount > X then approve")
- **Rule Sets**: Ordered execution with conflict resolution strategies
- **Version Control**: Full versioning with rollback support
- **Test Framework**: Built-in test case management with pass/fail tracking
- **Execution Engine**: High-performance rule evaluation with short-circuit logic
- **Audit Trail**: Complete execution history with input/output/context
- **Async Support**: Long-running rules with callback/webhook notification
- **Priority & Stop-on-Match**: Flexible execution control

### Natural Language Examples
```
"If the order total exceeds $10,000, require manager approval and notify finance team"

"Calculate shipping cost as 5% of subtree for orders under $100, free shipping over $100"

"Route purchase requests to procurement if category is 'IT Equipment' and amount > $5,000"

"Validate that supplier has valid ISO 9001 certification before creating purchase order"

"Apply 10% volume discount when quantity > 1000 and customer tier is 'Enterprise'"
```

### API Endpoints
```
POST   /ai-business-rules/rules                    - Create rule from natural language
POST   /ai-business-rules/rules/from-template      - Create rule from template
GET    /ai-business-rules/rules                    - List rules
GET    /ai-business-rules/rules/stats              - Organization statistics
GET    /ai-business-rules/rules/:id                - Get rule
GET    /ai-business-rules/rules/:id/stats          - Rule execution statistics
PUT    /ai-business-rules/rules/:id                - Update rule
DELETE /ai-business-rules/rules/:id                - Delete rule
POST   /ai-business-rules/rules/:id/compile        - Compile natural language
POST   /ai-business-rules/rules/:id/activate       - Activate rule
POST   /ai-business-rules/rules/:id/pause          - Pause rule
POST   /ai-business-rules/rules/:id/deprecate      - Deprecate rule
POST   /ai-business-rules/rules/:id/execute        - Execute rule
POST   /ai-business-rules/rules/:id/test           - Test rule with cases
GET    /ai-business-rules/rules/:id/executions     - Get execution history
POST   /ai-business-rules/templates                - Create template
GET    /ai-business-rules/templates                - List templates
POST   /ai-business-rules/rule-sets                - Create rule set
GET    /ai-business-rules/rule-sets                - List rule sets
POST   /ai-business-rules/rule-sets/:id/execute    - Execute rule set
```

---

## Integration Points

### With Existing Modules
- **AI/ML Platform**: AutoML experiments can use registered models from AI Model Registry
- **Streaming Analytics**: CEP patterns can trigger business rules on events
- **ML Explainability**: AutoML models automatically get explainability reports
- **Workflow Engine**: Business rules can trigger workflows as actions
- **Audit Module**: All rule executions automatically audited
- **Notifications**: Rule actions can send notifications via Notification Module

### Event Emissions
```
automl.experiment.created/started/paused/cancelled/completed/failed
automl.model.created/deployed
explainability.report.started/completed/failed
business-rule.created/compiled/executed/execution-error
```

---

## Database Migrations Required

The following new tables will be created:
- `automl_experiments`
- `automl_trials`
- `automl_models`
- `ml_explainability_reports`
- `business_rules`
- `business_rule_executions`
- `business_rule_templates`
- `business_rule_sets`
- `cep_patterns` (extends streaming-analytics)
- `cep_matches` (extends streaming-analytics)
- `cep_alerts` (extends streaming-analytics)

Run migrations with:
```bash
npm run migration:run
```

---

## Configuration

### Environment Variables
```env
# AutoML
AUTOML_MAX_CONCURRENT_EXPERIMENTS=10
AUTOML_DEFAULT_MAX_TRIALS=100
AUTOML_DEFAULT_MAX_RUNTIME_SECONDS=3600
AUTOML_ARTIFACT_STORAGE_PATH=/data/automl/artifacts

# ML Explainability
EXPLAINABILITY_MAX_SAMPLE_SIZE=10000
EXPLAINABILITY_DEFAULT_SAMPLE_SIZE=1000
EXPLAINABILITY_COMPUTE_TIMEOUT_MS=300000

# Business Rules
BUSINESS_RULES_MAX_EXECUTION_TIME_MS=5000
BUSINESS_RULES_CACHE_TTL_SECONDS=300
BUSINESS_RULES_ENABLE_NATURAL_LANGUAGE=true
```

---

## Testing

### Unit Tests
```bash
# AutoML
npm test -- automl

# ML Explainability
npm test -- ml-explainability

# Business Rules
npm test -- ai-business-rules
```

### Integration Tests
```bash
npm run test:e2e -- --grep "AutoML\|Explainability\|BusinessRules"
```

---

## Performance Benchmarks

| Module | Metric | Target |
|--------|--------|--------|
| AutoML | Trial scheduling latency | < 100ms |
| AutoML | Concurrent trials per experiment | 100 |
| Explainability | SHAP computation (1000 samples, 50 features) | < 30s |
| Explainability | LIME explanation (single instance) | < 5s |
| Business Rules | Rule execution (simple) | < 10ms |
| Business Rules | Rule execution (complex, 50 conditions) | < 100ms |
| Business Rules | Cache hit rate | > 95% |

---

## Security Considerations

- All modules enforce organization-level data isolation
- Rule execution sandboxed with resource limits
- Natural language processing uses allowlisted patterns only
- Model artifacts stored with encryption at rest
- Explainability data inherits model access controls
- Audit logging on all rule executions and model deployments

---

## Future Enhancements (Next Cycles)

1. **AutoML v2**: Neural Architecture Search (NAS), multi-objective optimization
2. **Explainability v2**: Causal inference, counterfactual fairness, model cards
3. **Business Rules v2**: Visual rule builder, decision tables, DMN editor
4. **MLOps Integration**: Automated retraining triggers, drift detection integration
5. **Federated AutoML**: Cross-organization model training with privacy