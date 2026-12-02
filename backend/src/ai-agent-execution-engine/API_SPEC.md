# AI Agent Execution Engine API Specification

## Base URL
```
/api/v1/ai-execution-engine
```

## Authentication
All endpoints require JWT authentication with appropriate role permissions.

## Roles
- `admin` - Full access to all endpoints
- `owner` - Full access to organization resources
- `developer` - Access to execution and development endpoints
- `operator` - Access to execution management
- `viewer` - Read-only access to monitoring and status

## Endpoints

### 1. Execute AI Agent

**POST** `/executions`

Execute a new AI agent with the specified configuration.

#### Request Body
```json
{
  "installation_id": "uuid",
  "name": "string",
  "input_data": { "records": [...] },
  "configuration": { "param": "value" },
  "context": { "variables": {} },
  "trigger": "manual|scheduled|webhook|api|automation|event|batch",
  "priority": 0,
  "scheduled_at": "2024-01-01T00:00:00Z",
  "timeout_ms": 300000,
  "notifications": {
    "on_success": true,
    "on_failure": true,
    "channels": {
      "email": ["admin@example.com"],
      "slack": ["#notifications"]
    }
  },
  "correlation_id": "string",
  "parent_execution_id": "uuid",
  "tags": { "key": "value" }
}
```

#### Response
```json
{
  "id": "uuid",
  "organization_id": "uuid",
  "name": "string",
  "trigger": "manual",
  "status": "pending",
  "input": {},
  "configuration": {},
  "created_at": "2024-01-01T00:00:00Z",
  "scheduled_at": "2024-01-01T00:00:00Z"
}
```

---

### 2. Batch Execute AI Agents

**POST** `/executions/batch`

Execute multiple AI agents in parallel.

#### Request Body
```json
{
  "installations": [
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

#### Response
```json
{
  "created": [
    {
      "id": "uuid",
      "status": "pending",
      ...
    }
  ],
  "failed": [
    {
      "index": 0,
      "error": "Error message"
    }
  ]
}
```

---

### 3. List Executions

**GET** `/executions`

List executions with optional filters.

#### Query Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| status | enum | Filter by status (pending, queued, running, completed, failed, cancelled) |
| trigger | enum | Filter by trigger type |
| page | number | Page number (default: 1) |
| limit | number | Items per page (default: 50) |
| search | string | Search in execution name |

#### Response
```json
{
  "data": [
    {
      "id": "uuid",
      "name": "string",
      "status": "completed",
      "trigger": "manual",
      "created_at": "2024-01-01T00:00:00Z"
    }
  ],
  "total": 100,
  "page": 1,
  "limit": 50
}
```

---

### 4. Get Execution Details

**GET** `/executions/:id`

Get detailed information about a specific execution.

#### Response
```json
{
  "id": "uuid",
  "organization_id": "uuid",
  "name": "string",
  "trigger": "manual",
  "status": "completed",
  "input": {},
  "configuration": {},
  "context": {},
  "metrics": {
    "duration": 1234,
    "cpu_time_ms": 100,
    "memory_peak_mb": 50,
    "cost_usd": 0.01,
    "tokens_processed": {
      "input_tokens": 100,
      "output_tokens": 200,
      "total_tokens": 300
    }
  },
  "result": {
    "output": {},
    "summary": "Execution completed",
    "confidence": 0.95
  },
  "error": null,
  "created_at": "2024-01-01T00:00:00Z",
  "completed_at": "2024-01-01T00:00:01Z"
}
```

---

### 5. Cancel Execution

**POST** `/executions/:id/cancel`

Cancel a running or pending execution.

#### Response
```json
{
  "id": "uuid",
  "status": "cancelled",
  "cancelled_at": "2024-01-01T00:00:00Z"
}
```

---

### 6. Retry Execution

**POST** `/executions/:id/retry`

Retry a failed execution with optional checkpoint resumption.

#### Query Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| fromCheckpoint | boolean | Resume from last checkpoint |

#### Response
```json
{
  "id": "uuid",
  "status": "pending",
  "parent_execution_id": "original-uuid",
  "created_at": "2024-01-01T00:00:00Z"
}
```

---

### 7. Reschedule Execution

**PUT** `/executions/:id/reschedule`

Reschedule a pending execution.

#### Request Body
```json
{
  "scheduled_at": "2024-01-02T00:00:00Z",
  "timezone": "America/New_York"
}
```

---

### 8. Get Execution Logs

**GET** `/executions/:id/logs`

Get execution logs with optional level filter.

#### Query Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| level | string | Filter by log level (debug, info, warn, error) |

#### Response
```json
[
  {
    "level": "info",
    "message": "Execution started",
    "timestamp": "2024-01-01T00:00:00Z"
  }
]
```

---

### 9. Get Execution Metrics

**GET** `/executions/:id/metrics`

Get execution metrics.

#### Query Parameters
| Parameter | Type | Description |
|-----------|------|-------------|
| metricTypes | string | Comma-separated list of metric types |

#### Response
```json
[
  {
    "execution_id": "uuid",
    "metric_type": "execution_duration",
    "value": 1234.56,
    "unit": "milliseconds",
    "tags": {},
    "created_at": "2024-01-01T00:00:00Z"
  }
]
```

---

## Monitoring Endpoints

### 10. Get System Health

**GET** `/monitoring/health`

Get comprehensive system health report.

#### Response
```json
{
  "timestamp": "2024-01-01T00:00:00Z",
  "overall_health": "healthy",
  "status": {
    "executions": "healthy",
    "workers": "healthy",
    "queues": "healthy"
  },
  "metrics": {
    "executions": {
      "total": 100,
      "by_status": {
        "completed": 80,
        "failed": 5,
        "running": 10,
        "pending": 5
      },
      "success_rate": 0.8,
      "avg_duration_seconds": 1.5
    },
    "resources": {
      "workers": {
        "total": 10,
        "online": 9,
        "busy": 5,
        "offline": 0
      }
    }
  },
  "issues": []
}
```

---

### 11. Get Dashboard

**GET** `/monitoring/dashboard`

Get metrics dashboard data.

#### Response
```json
{
  "executions": {
    "total": 1000,
    "by_status": {},
    "by_trigger": {},
    "success_rate": 0.95,
    "avg_duration_seconds": 1.2,
    "throughput_per_hour": 41
  },
  "resources": {
    "workers": {
      "total": 20,
      "online": 19,
      "busy": 10,
      "offline": 1,
      "avg_utilization": 0.52
    },
    "pools": {
      "total": 5,
      "active": 5,
      "regions": ["us-east", "us-west", "eu-west"]
    }
  },
  "infrastructure": {
    "queues": {
      "pending": 50,
      "processing": 10,
      "delayed": 5
    }
  }
}
```

---

### 12. Get Anomalies

**GET** `/monitoring/anomalies`

Detect system anomalies.

#### Response
```json
{
  "anomalies": [
    {
      "type": "high_error_rate",
      "severity": "high",
      "description": "Error rate is 15% (15/100) in the last hour",
      "affected_executions": [],
      "recommendation": "Check execution logs and agent code for common issues"
    }
  ]
}
```

---

### 13. Get Queue Statistics

**GET** `/monitoring/queues`

Get queue statistics.

#### Response
```json
{
  "pending": 50,
  "processing": 10,
  "completed": 1000,
  "failed": 50,
  "delayed": 5,
  "cancelled": 10,
  "total": 1125,
  "byQueue": {
    "organization-123-main": {
      "pending": 30,
      "processing": 5
    }
  }
}
```

---

## Error Responses

### 400 Bad Request
```json
{
  "statusCode": 400,
  "message": "Validation failed",
  "error": "Bad Request"
}
```

### 401 Unauthorized
```json
{
  "statusCode": 401,
  "message": "Unauthorized",
  "error": "Unauthorized"
}
```

### 403 Forbidden
```json
{
  "statusCode": 403,
  "message": "Access denied",
  "error": "Forbidden"
}
```

### 404 Not Found
```json
{
  "statusCode": 404,
  "message": "Execution not found",
  "error": "Not Found"
}
```

### 500 Internal Server Error
```json
{
  "statusCode": 500,
  "message": "Internal server error",
  "error": "Internal Server Error"
}
```

## Rate Limiting

API requests are rate-limited based on user role:
- Admin/Owner: 1000 requests/minute
- Developer: 500 requests/minute
- Operator: 200 requests/minute
- Viewer: 100 requests/minute

## WebSocket Support

Real-time execution updates are available via Socket.IO:
- Connection: `wss://api.indnet.in/socket.io`
- Events: `execution.started`, `execution.completed`, `execution.failed`
- Namespace: `/ai-execution`