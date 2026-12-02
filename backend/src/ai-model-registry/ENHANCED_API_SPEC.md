# Enhanced AI Model Registry API Specification

## Overview

This document describes the enhanced API endpoints for the AI Model Registry, providing industry-grade production-quality model lifecycle management with business context, health monitoring, cost optimization, and advanced deployment capabilities.

## Base URL

```
https://api.indnet.in/api/v1/ai-model-registry-enhanced
```

## Authentication

All endpoints require Bearer token authentication (`Authorization: Bearer <access_token>`).

## Endpoints

### 1. Enhanced Model Management

#### POST `/models`
Create an enhanced AI model with business context and requirements.

**Request Body:**
```json
{
  "name": "string",
  "description": "string",
  "type": "classification|regression|clustering|anomaly_detection|recommendation|nlp|computer_vision|time_series|reinforcement_learning|generative|multimodal|custom",
  "framework": "tensorflow|pytorch|scikit_learn|xgboost|lightgbm|catboost|onnx|huggingface|langchain|custom",
  "framework_version": "string",
  "visibility": "private|organization|public",
  "tags": ["string"],
  
  "use_case": "string",
  "business_impact": "low|medium|high|critical",
  "sla_requirements": {
    "max_latency_ms": 100,
    "availability_target": 99.9,
    "accuracy_threshold": 0.95
  },
  "cost_structure": {
    "estimated_monthly_cost": 1500,
    "billing_model": "pay_per_use",
    "cost_center": "ML-R&D"
  },
  "security_profile": {
    "data_classification": "confidential",
    "encryption_required": true,
    "pii_handling": false
  },
  "performance_targets": {
    "target_accuracy": 0.95,
    "target_latency_ms": 50,
    "target_throughput": 1000
  },
  "explainability_config": {
    "required": true,
    "methods": ["shap", "lime"]
  },
  "fairness_config": {
    "required": true,
    "protected_attributes": ["gender", "race"],
    "fairness_threshold": 0.8
  }
}
```

**Response:** `201 Created` - Model entity

---

#### GET `/models`
List models with enhanced filtering options.

**Query Parameters:**
- `use_case`: Filter by business use case
- `business_impact`: Filter by impact level
- `has_drift_issues`: Filter models with drift issues
- `needs_attention`: Filter models requiring action
- `health_status`: Filter by health status
- `page`: Page number (default: 1)
- `limit`: Results per page (default: 50)

**Response:** 
```json
{
  "models": [Model[]],
  "total": 100,
  "page": 1,
  "limit": 50
}
```

---

### 2. Model Health Monitoring

#### GET `/models/{modelId}/health`
Get comprehensive model health report.

**Response:**
```json
{
  "model_id": "uuid",
  "health_status": "healthy|degraded|critical|unknown",
  "last_checked": "2024-01-15T10:00:00Z",
  "metrics_summary": {
    "accuracy": 0.95,
    "latency_ms": 45.2,
    "throughput": 1250,
    "error_rate": 0.01,
    "drift_score": 0.05,
    "data_quality": 0.98
  },
  "recent_issues": [
    {
      "type": "data_drift",
      "severity": "high",
      "timestamp": "2024-01-15T09:30:00Z",
      "message": "Feature distribution shift detected"
    }
  ],
  "recommendations": [
    "Retrain model with updated dataset",
    "Consider feature engineering"
  ],
  "next_check_due": "2024-01-15T16:00:00Z"
}
```

#### GET `/models/health/all`
Get health reports for all models in organization.

**Response:** Array of `HealthReport` objects

---

### 3. Model Comparison

#### POST `/models/compare`
Compare multiple models across metrics.

**Request Body:**
```json
{
  "modelIds": ["uuid1", "uuid2"],
  "metrics": ["accuracy", "latency_ms", "throughput"],
  "timeframe": "7d"
}
```

**Response:**
```json
{
  "models": [
    {
      "id": "uuid",
      "name": "Model A",
      "type": "classification",
      "metrics_comparison": {
        "accuracy": {
          "current": 0.95,
          "baseline": 0.92,
          "trend": "improving",
          "confidence": 0.85
        }
      },
      "recommendation": "promote"
    }
  ],
  "summary": {
    "best_performing": "Model A",
    "slowest": "Model B",
    "most_cost_effective": "Model A"
  }
}
```

---

### 4. Advanced Deployment

#### POST `/models/{modelId}/deploy-with-config`
Deploy model with advanced configuration.

**Request Body:**
```json
{
  "target": "kubernetes",
  "region": "us-west-2",
  "instance_type": "ml.g4dn.xlarge",
  "min_replicas": 1,
  "max_replicas": 5,
  "autoscale_metrics": [
    {
      "type": "cpu",
      "target_value": 70
    }
  ],
  "scaling_policy": "cpu",
  "resource_requirements": {
    "cpu": "2",
    "memory": "8Gi",
    "gpu": 1
  },
  "network_config": {
    "vpc_id": "vpc-12345",
    "security_groups": ["sg-12345"]
  },
  "cost_optimization": {
    "spot_instances": true,
    "auto_stop_idle": true,
    "idle_timeout_minutes": 30
  }
}
```

**Response:** `201 Created` - Deployment entity

---

### 5. Model Experimentation

#### POST `/models/{modelId}/experiments`
Create a model experiment.

**Request Body:**
```json
{
  "type": "hyperparameter_tuning",
  "name": "Hyperparameter Optimization Run 1",
  "description": "Tuning learning rate and batch size",
  "configuration": {
    "search_space": {
      "learning_rate": {"min": 0.001, "max": 0.1, "log": true},
      "batch_size": {"values": [16, 32, 64, 128]}
    },
    "algorithm": "bayesian",
    "max_trials": 50,
    "early_stopping": {
      "enabled": true,
      "metric": "validation_loss",
      "patience": 5
    },
    "resource_budget": {
      "cpu_hours": 100,
      "gpu_hours": 50
    }
  }
}
```

**Response:** `201 Created` - Experiment entity

---

### 6. Bulk Operations

#### PATCH `/models/bulk-promote`
Bulk promote models to specified status.

**Request Body:**
```json
{
  "modelIds": ["uuid1", "uuid2"],
  "targetStatus": "production"
}
```

**Response:**
```json
{
  "promoted": ["uuid1", "uuid2"],
  "skipped": [
    {
      "id": "uuid3",
      "reason": "Unvalidated versions exist (3)"
    }
  ],
  "errors": []
}
```

---

### 7. Cost Optimization

#### GET `/models/cost-optimization-suggestions`
Get cost optimization suggestions for all models.

**Response:**
```json
[
  {
    "model_id": "uuid",
    "model_name": "Model A",
    "status": "production",
    "deployment_count": 2,
    "current_monthly_cost": 1500,
    "potential_savings": 300,
    "suggestions": [
      "Consolidate deployments",
      "Use reserved instances for stable traffic"
    ],
    "action_required": true
  }
]
```

---

### 8. Model Lifecycle

#### POST `/models/{modelId}/retire`
Initiate model retirement process.

**Request Body:**
```json
{
  "reason": "Model accuracy has degraded below threshold",
  "archiveAtEndpoints": true
}
```

**Response:**
```json
{
  "message": "Model retirement process initiated",
  "model_id": "uuid",
  "status": "retirement_initiated"
}
```

#### POST `/models/{modelId}/export`
Export model with all artifacts and lineage.

**Response:**
```json
{
  "model_id": "uuid",
  "export_package": {
    "includes": ["model_metadata", "versions", "artifacts", "lineage", "metrics", "explanations"],
    "format": "json",
    "generated_by": "user-uuid",
    "generated_at": "2024-01-15T10:00:00Z"
  }
}
```

---

#### POST `/models/import`
Import model from external source.

**Request Body (multipart form-data):**
- `model_data`: Model definition
- `source_system`: Source system identifier
- `mapping`: Optional field mapping

---

## Error Responses

Common error responses follow the standard format:

```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request",
  "requestId": "req-12345"
}
```

### Status Codes

- `201` - Resource created successfully
- `200` - Request successful
- `400` - Invalid request data
- `401` - Authentication required
- `403` - Insufficient permissions
- `404` - Resource not found
- `409` - Conflict (duplicate name, etc.)
- `422` - Validation error
- `500` - Internal server error

---

## Rate Limiting

API requests are rate-limited per organization:
- 100 requests per minute for standard operations
- 10 requests per minute for health checks
- Burst limits apply for bulk operations

## Versioning

API version is specified in the URL path: `/api/v1/ai-model-registry-enhanced/`

Breaking changes will be versioned to `/api/v2/`

## WebSocket Events

For real-time updates, subscribe to these events:
- `model.health.updated` - Model health metric updated
- `model.deployment.status_changed` - Deployment status changed
- `model.drift.detected` - Data drift detected in model
- `model.experiment.completed` - Experiment run completed

## SDK Generation

An SDK is automatically generated from this OpenAPI specification:
- TypeScript/JavaScript: `@indnetglobal/sdk`
- Python: `indnet-sdk-python`
- Java: `com.indnetglobal:indnet-sdk-java`