# AI Agent Execution Engine - Deployment Checklist

## Prerequisites

### Infrastructure
- [x] PostgreSQL database with proper indexing
- [x] Redis instance for caching and pub/sub
- [x] Redis module configured in NestJS
- [x] TypeORM entities migrated
- [x] Environment variables configured:
  - `JWT_SECRET` (required)
  - `JWT_REFRESH_SECRET` (required)
  - `RESEND_API_KEY` (optional, for email)
  - `REDIS_URL` (optional, for distributed deployments)
  - `MAX_CONCURRENT_EXECUTIONS` (default: 100)
  - `EXECUTION_TIMEOUT` (default: 300000ms)
  - `CHECKPOINT_INTERVAL_MS` (default: 30000ms)

### Environment Variables
```bash
# Required
JWT_SECRET=your-super-secret-jwt-key
JWT_REFRESH_SECRET=your-super-secret-refresh-key

# Optional
RESEND_API_KEY=your-resend-api-key
REDIS_URL=redis://localhost:6379
ELASTICSEARCH_URL=http://localhost:9200
AWS_ACCESS_KEY_ID=your-aws-key
AWS_SECRET_ACCESS_KEY=your-aws-secret
MAX_CONCURRENT_EXECUTIONS=100
EXECUTION_TIMEOUT=300000
CHECKPOINT_INTERVAL_MS=30000
```

## Database Migration Check

### Run Migrations
```bash
npm run typeorm migration:run
```

### Verify Tables Created
- [x] `ai_agent_executions`
- [x] `ai_agent_execution_logs`
- [x] `ai_agent_execution_metrics`
- [x] `ai_agent_worker_nodes`
- [x] `ai_agent_task_queues`
- [x] `ai_agent_resource_pools`

### Verify Indexes
```sql
-- Core indexes
CREATE INDEX idx_execution_org_status ON ai_agent_executions(organization_id, status);
CREATE INDEX idx_execution_installation_status ON ai_agent_executions(installation_id, status);
CREATE INDEX idx_execution_created_at ON ai_agent_executions(created_at);
CREATE INDEX idx_execution_trigger ON ai_agent_executions(trigger);
CREATE INDEX idx_execution_workflow_id ON ai_agent_executions(workflow_id);

-- Worker indexes
CREATE INDEX idx_worker_status_region ON ai_agent_worker_nodes(status, region);
CREATE INDEX idx_worker_org_id ON ai_agent_worker_nodes(organization_id);

-- Resource pool indexes
CREATE INDEX idx_pool_org_region ON ai_agent_resource_pools(organization_id, region);
```

## Service Registration

### AppModule Updates
The following modules are already registered in `app.module.ts`:

```
- AiAgentExecutionEngineModule (global)
- AiAgentMarketplaceModule
- AuditModule
- NotificationsModule
- RedisModule
- CacheModule
```

### Schedule Module
Ensure `ScheduleModule` is configured for cron jobs:
```typescript
ScheduleModule.forRoot() // In AiAgentExecutionEngineModule
```

## API Gateway Configuration

### CORS Configuration
Add to allowed origins if needed:
```typescript
app.enableCors({
  origin: [
    'https://indnet.in',
    'https://www.indnet.in',
    'https://app.indnet.in',
    // Add frontend URLs
  ],
  credentials: true,
});
```

### Rate Limiting
Consider adding rate limits for execution endpoints:
```
POST /executions - 10/min per user
GET /executions - 60/min per user
GET /monitoring/* - 30/min per user
```

## Security Checklist

### [ ] Authentication
- [x] JWT authentication via `JwtAuthGuard`
- [x] Organization scoping via `OrgScopeGuard`
- [x] Role-based access via `RolesGuard`

### [ ] Authorization
- [x] Roles: `admin`, `owner`, `developer`, `operator`, `viewer`
- [x] Endpoint-level role checks
- [x] Organization isolation

### [ ] Secrets Management
- [x] JWT secrets in environment
- [x] No secrets in code
- [x] Consider vault for production secrets

### [ ] Data Protection
- [x] Tenant data isolation
- [x] Private endpoints for sensitive operations
- [x] Audit logging for mutations

## Monitoring & Alerting

### Health Check Endpoints
```
GET /api/v1/health - Overall health
GET /api/v1/ai-execution-engine/monitoring/health - Engine health
```

### Metrics Collection
```
GET /api/v1/ai-execution-engine/monitoring/dashboard
GET /api/v1/ai-execution-engine/analytics/summary
GET /api/v1/ai-execution-engine/analytics/performance
```

### Alert Rules
Consider implementing alerts for:
- [ ] High error rate (>10%)
- [ ] Long execution duration
- [ ] Worker pool exhaustion
- [ ] Queue backlog > 1000 tasks
- [ ] Cost threshold exceeded

## Performance Tuning

### Database Connection Pool
```typescript
TypeOrmModule.forRoot({
  // ...
  extra: {
    max: 20, // Connection pool size
  },
})
```

### Redis Configuration
```typescript
RedisModule.forRoot({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT) || 6379,
  keyPrefix: 'indnet:ai-exec:',
})
```

### Cache TTL
Consider increasing cache TTL for:
- [ ] Template list (5 minutes)
- [ ] Dashboard metrics (1 minute)
- [ ] Worker pool status (30 seconds)

## Testing Checklist

### Unit Tests
- [ ] AiAgentExecutionEngineService test coverage > 80%
- [ ] Execution orchestrator tests
- [ ] Monitoring service tests
- [ ] Worker pool tests

### Integration Tests
- [ ] Execution lifecycle tests
- [ ] Checkpoint create/resume tests
- [ ] Batch execution tests
- [ ] Workflow execution tests

### Load Tests
- [ ] Concurrent execution limit test
- [ ] Worker pool scaling test
- [ ] Queue backlog processing test

## Go-Live Steps

### Pre-Launch
1. [ ] Run full test suite
2. [ ] Performance testing completed
3. [ ] Security audit passed
4. [ ] Monitoring configured
5. [ ] Rollback plan documented

### Launch
1. [ ] Deploy to staging environment
2. [ ] Smoke test critical paths
3. [ ] Deploy to production
4. [ ] Monitor for 1 hour
5. [ ] Address any issues

### Post-Launch
1. [ ] Verify metrics collection
2. [ ] Test alerting rules
3. [ ] Document operational procedures
4. [ ] Update documentation

## Rollback Plan

If issues occur:
1. Stop new instance
2. Restore previous deployment
3. Clear any stuck executions
4. Notify stakeholders
5. Investigate root cause

## Capacity Planning

### Initial Capacity
- Max concurrent executions: 100
- Worker pool size: 10-50 workers
- Daily execution limit: 10,000
- Monthly cost budget: $5,000 USD

### Scaling Thresholds
- Auto-scale when utilization > 80%
- Alert when > 95% utilization
- Block new executions when limit reached

## Documentation Updates

### Required Updates
- [ ] API specification (docs/api_specification.md)
- [ ] Architecture documentation
- [ ] Operations runbook
- [ ] User documentation
- [ ] Developer onboarding guide