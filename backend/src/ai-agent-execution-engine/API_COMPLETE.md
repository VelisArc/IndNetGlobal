# AI Agent Execution Engine - Complete API Specification

## Overview

The AI Agent Execution Engine provides comprehensive orchestration, execution, monitoring, and lifecycle management for AI agents within the IndNetGlobal platform.

## Base URL

```
/api/v1/ai-execution-engine
```

## Authentication

All endpoints require Bearer token authentication via JWT or API key.

---

## Core Execution Endpoints

### POST /executions
Execute a new AI agent

**Request Body:**
```json
{
  "installation_id": "uuid",
  "name": "string",
  "input_data": { "key": "value" },
  "configuration": { "optional": "config" },
  "context": { "optional": "context" },
  "trigger": "manual|scheduled|webhook|api|automation|event|batch",
  "priority": 0,
  "scheduled_at": "2024-01-01T00:00:00Z",
  "timeout_ms": 300000,
  "notifications": {
    "on_success": true,
    "on_failure": true,
    "channels": {
      "email": ["user@example.com"],
      "slack": ["C123456"],
      "webhook": ["https://hooks.example.com"]
    }
  },
  "correlation_id": "string",
  "parent_execution_id": "uuid",
  "tags": { "key": "value" },
  "retry_policy": {
    "max_attempts": 3,
    "backoff_multiplier": 2,
    "initial_delay_ms": 1000,
    "max_delay_ms": 60000
  },
  "checkpoint": {
    "enabled": true,
    "interval_ms": 30000
  },
  "streaming": {
    "enabled": true,
    "chunk_size": 1000
  }
}
```

**Response:**
```json
{
  "id": "uuid",
  "organization_id": "uuid",
  "installation_id": "uuid",
  "name": "string",
  "trigger": "string",
  "status": "pending|queued|running|completed|failed|cancelled|timeout|retrying|paused",
  "created_at": "ISO8601",
  "started_at": "ISO8601",
  "completed_at": "ISO8601",
  "metrics": { /* metrics object */ }
}
```

### POST /executions/batch
Batch execute multiple AI agents

**Request Body:**
```json
{
  "executions": [
    {
      "installation_id": "uuid",
      "name": "string",
      "input_data": {},
      "configuration": {}
    }
  ],
  "parallel": 5,
  "stop_on_error": false
}
```

**Response:**
```json
{
  "created": [/* AiAgentExecution[] */],
  "failed": [
    {
      "index": 0,
      "error": "string"
    }
  ]
}
```

### GET /executions
List executions with filters

**Query Parameters:**
- `status`: ExecutionStatus[] - Filter by status
- `trigger`: ExecutionTrigger[] - Filter by trigger
- `page`: number (default: 1)
- `limit`: number (default: 50)
- `search`: string - Search in execution name
- `createdAfter`: ISO8601 - Filter by creation date
- `createdBefore`: ISO8601 - Filter by creation date
- `tags`: record - Filter by tags

**Response:**
```json
{
  "data": [/* AiAgentExecution[] */],
  "total": 100,
  "page": 1,
  "limit": 50,
  "hasNext": true,
  "hasPrev": false
}
```

### GET /executions/:id
Get execution details

**Response:** AiAgentExecution entity

### GET /executions/:id/logs
Get execution logs

**Query Parameters:**
- `level`: debug|info|warn|error - Filter by log level

**Response:**
```json
[
  {
    "level": "info",
    "message": "string",
    "timestamp": "ISO8601",
    "worker_id": "uuid"
  }
]
```

### GET /executions/:id/metrics
Get execution metrics

**Query Parameters:**
- `metricTypes`: string[] - Filter metrics by type

**Response:**
```json
[
  {
    "execution_id": "uuid",
    "metric_type": "string",
    "value": 123.45,
    "unit": "string",
    "tags": {},
    "created_at": "ISO8601"
  }
]
```

---

## Lifecycle Management Endpoints

### POST /lifecycle/executions/:id/pause
Pause an execution (suspend, not cancel)

**Request Body:**
```json
{ "reason": "Maintenance window" }
```

### POST /lifecycle/executions/:id/resume
Resume a paused execution

**Request Body:**
```json
{ "resumeFromCheckpoint": false }
```

### POST /lifecycle/executions/:id/terminate
Terminate execution

**Request Body:**
```json
{ 
  "force": false,
  "reason": "Emergency stop",
  "drainWorkers": true 
}
```

### POST /lifecycle/executions/:id/scale
Scale execution resources

**Request Body:**
```json
{
  "cpu": "2",
  "memory": "4Gi",
  "storage": "100Gi",
  "gpu": 1
}
```

### POST /lifecycle/executions/:id/workers/attach
Attach additional workers

**Query Parameters:**
- `workerIds`: string[] - List of worker IDs to attach

### GET /lifecycle/executions/:id
Get execution lifecycle state

**Response:**
```json
{
  "status": "running",
  "createdAt": "ISO8601",
  "startedAt": "ISO8601",
  "completedAt": "ISO8601",
  "pausedAt": "ISO8601",
  "resumedAt": "ISO8601",
  "cancelledAt": "ISO8601",
  "failedAt": "ISO8601",
  "lastUpdated": "ISO8601",
  "checkpointAvailable": true,
  "checkpoint": {},
  "metadata": {}
}
```

### POST /lifecycle/executions/bulk/pause
Bulk pause multiple executions

**Request Body:**
```json
{
  "executionIds": ["uuid1", "uuid2"],
  "reason": "Maintenance"
}
```

### POST /lifecycle/executions/bulk/resume
Bulk resume multiple executions

**Request Body:**
```json
{
  "executionIds": ["uuid1", "uuid2"],
  "resumeFromCheckpoint": false
}
```

---

## Analytics Endpoints

### GET /analytics/summary
Get execution summary for organization

**Query Parameters:**
- `days`: number (default: 7) - Number of days to include
- `useCache`: boolean (default: true) - Use cached results

**Response:**
```json
{
  "totalExecutions": 1000,
  "successRate": 95.5,
  "avgDuration": 125000,
  "totalCost": 1250.50,
  "byStatus": {
    "completed": 950,
    "failed": 30,
    "running": 10,
    "pending": 10
  },
  "byTrigger": {
    "manual": 500,
    "scheduled": 300,
    "api": 200
  },
  "byHour": {
    "0": 50,
    "1": 30,
    "2": 20
  },
  "topExecutors": [
    { "userId": "uuid", "count": 100 }
  ]
}
```

### GET /analytics/cost
Get cost analysis

**Query Parameters:**
- `days`: number (default: 30) - Number of days to analyze

**Response:**
```json
{
  "totalCostUsd": 12500.50,
  "costByType": {
    "gpt-4": 8000.00,
    "gpt-3.5-turbo": 4500.50
  },
  "costByOrganization": {
    "org-uuid": 12500.50
  },
  "budgetUtilization": 78.5,
  "projectedNextMonth": 14000.00,
  "savingsOpportunities": [
    {
      "recommendation": "Optimize long-running executions",
      "potentialSavings": 1875.08
    }
  ]
}
```

### GET /analytics/performance
Get performance insights

**Query Parameters:**
- `hours`: number (default: 24) - Hours to analyze
- `limit`: number (default: 100) - Number of results

**Response:**
```json
{
  "avgLatency": 12500,
  "p95Latency": 25000,
  "p99Latency": 45000,
  "throughput": 50,
  "errorRate": 2.5,
  "resourceUtilization": {
    "cpu": { "avg": 45.5, "p95": 78.2 },
    "memory": { "avg": 2048.5, "p95": 4096.0 }
  },
  "bottlenecks": [
    {
      "resource": "execution_time",
      "utilization": 65.0,
      "recommendation": "Review agent complexity"
    }
  ]
}
```

### GET /analytics/agent-performance
Get agent performance metrics

**Query Parameters:**
- `agentId`: string - Filter by agent
- `sortBy`: latency|cost|successRate (default: latency)
- `limit`: number (default: 20)

**Response:**
```json
[
  {
    "agentId": "uuid",
    "agentName": "string",
    "totalExecutions": 500,
    "successRate": 98.5,
    "avgDuration": 15000,
    "totalCost": 1250.50,
    "avgLatencyMs": 15000,
    "p95LatencyMs": 30000,
    "errorRate": 1.5,
    "lastExecutedAt": "ISO8601"
  }
]
```

### GET /analytics/real-time
Get real-time metrics

**Query Parameters:**
- `window`: number (default: 3600) - Time window in seconds

**Response:**
```json
{
  "currentExecutions": 10,
  "queuedExecutions": 5,
  "completedExecutions": 50,
  "failedExecutions": 2,
  "avgLatency": 12500,
  "throughputLastHour": 50,
  "resourceUtilization": {
    "cpu": 45.5,
    "memory": 2048.5
  }
}
```

### GET /analytics/trends
Get execution trend analysis

**Query Parameters:**
- `days`: number (default: 30) - Number of days to analyze

**Response:**
```json
[
  {
    "date": "2024-01-01",
    "totalExecutions": 100,
    "successRate": 95.0,
    "avgDuration": 12000,
    "totalCost": 125.50,
    "errorRate": 5.0
  }
]
```

---

## Notification Management Endpoints

### POST /notifications/executions/:id/subscriptions
Subscribe to execution events via webhook

**Request Body:**
```json
{
  "webhookUrl": "https://hooks.example.com",
  "events": ["status_change", "progress", "completed"],
  "secret": "optional-hmac-secret",
  "active": true
}
```

**Response:**
```json
{
  "subscriptionId": "uuid",
  "webhookUrl": "https://hooks.example.com",
  "events": ["status_change", "progress", "completed"]
}
```

### GET /notifications/executions/:id/subscriptions
Get all subscriptions for an execution

**Response:**
```json
[
  {
    "subscriptionId": "uuid",
    "type": "webhook",
    "url": "https://hooks.example.com",
    "events": ["status_change", "progress"]
  }
]
```

### DELETE /notifications/subscriptions/:subscriptionId
Unsubscribe from execution events

---

## WebSocket Events

The engine emits real-time events via Socket.IO:

```javascript
// Connection with JWT auth
const socket = io('https://api.indnet.in', {
  auth: { token: 'jwt-token' }
});

// Listen for execution events
socket.on('ai-agent.execution.created', (data) => {
  console.log('New execution:', data.executionId);
});

socket.on('ai-agent.execution.started', (data) => {
  console.log('Execution started:', data.executionId);
});

socket.on('ai-agent.execution.progress', (data) => {
  console.log('Progress:', data.executionId, data.progress);
});

socket.on('ai-agent.execution.completed', (data) => {
  console.log('Execution completed:', data.executionId);
});

socket.on('ai-agent.execution.failed', (data) => {
  console.log('Execution failed:', data.executionId, data.error);
});

socket.on('ai-agent.execution.terminated', (data) => {
  console.log('Execution terminated:', data.executionId);
});
```

---

## Error Responses

```json
{
  "statusCode": 404,
  "message": "Execution not found",
  "error": "NotFound",
  "timestamp": "ISO8601",
  "path": "/api/v1/ai-execution-engine/executions/uuid",
  "requestId": "unique-id"
}
```

---

## Rate Limiting

- **General**: 100 requests per minute per client
- **Batch operations**: 10 batch requests per minute
- **Webhook deliveries**: 60 requests per minute per endpoint

---

## CORS Headers

All responses include:
- `X-Request-Id`: Unique request identifier
- `RateLimit-Limit`: Maximum requests per window
- `RateLimit-Remaining`: Remaining requests in window
- `RateLimit-Reset`: Reset time in Unix timestamp