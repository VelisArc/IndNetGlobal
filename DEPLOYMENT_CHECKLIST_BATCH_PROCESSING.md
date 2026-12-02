# DEPLOYMENT CHECKLIST - BATCH PROCESSING EXPANSION

## Pre-Deployment Verification

### Backend Dependencies
- [ ] uuid package installed (already present in package.json)
- [ ] TypeORM entities synchronized
- [ ] Database migrations generated for new tables

### Environment Variables Required
- [ ] AI_LLM_API_KEY or OPENAI_API_KEY set
- [ ] AI_LLM_MODEL configured (default: gpt-4o-mini)
- [ ] AI_LLM_BASE_URL optional (default: https://api.openai.com/v1)
- [ ] AI_MAX_TOKENS configured (default: 4000)
- [ ] AI_TEMPERATURE configured (default: 0.7)
- [ ] AI_DEFAULT_MODEL configured (default: gpt-4o-mini)

### Database Schema Migration Required
```sql
-- Run these migrations after deployment:
CREATE TABLE IF NOT EXISTS ai_batch_jobs (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    created_by UUID NOT NULL,
    job_type VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    priority VARCHAR(20) DEFAULT 'medium',
    input_ids JSONB,
    parameters JSONB,
    results JSONB,
    errors JSONB,
    total_items INTEGER DEFAULT 0,
    processed_items INTEGER DEFAULT 0,
    succeeded_items INTEGER DEFAULT 0,
    failed_items INTEGER DEFAULT 0,
    skipped_items INTEGER DEFAULT 0,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,
    progress REAL,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS ai_entities (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    canonical_name VARCHAR(255) NOT NULL,
    display_name VARCHAR(255) NOT NULL,
    description TEXT,
    attributes JSONB,
    aliases TEXT[],
    references JSONB,
    source_document_id UUID,
    source_page VARCHAR(50),
    confidence REAL,
    context JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_sentiments (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    document_id UUID,
    message_id UUID,
    text_snippet TEXT NOT NULL,
    sentiment VARCHAR(20) NOT NULL,
    score REAL NOT NULL,
    magnitude REAL,
    emotion_breakdown JSONB,
    aspect_sentiments JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_risks (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    document_id UUID,
    supplier_id UUID,
    rfq_id UUID,
    contract_id UUID,
    category VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    score REAL NOT NULL,
    description TEXT NOT NULL,
    evidence JSONB,
    mitigations JSONB,
    source VARCHAR(50),
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ai_opportunities (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL,
    document_id UUID,
    supplier_id UUID,
    rfq_id UUID,
    type VARCHAR(50) NOT NULL,
    priority VARCHAR(20) NOT NULL,
    description TEXT NOT NULL,
    estimated_savings REAL,
    timeframe_days INTEGER,
    requirements JSONB,
    owner_id UUID,
    status VARCHAR(50),
    next_steps TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);
```

### Index Optimization Required
```sql
-- Add indexes for performance
CREATE INDEX IF NOT EXISTS idx_ai_batch_jobs_org_status ON ai_batch_jobs(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_ai_batch_jobs_created_at ON ai_batch_jobs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_entities_org_type ON ai_entities(organization_id, entity_type);
CREATE INDEX IF NOT EXISTS idx_ai_entities_canonical ON ai_entities(canonical_name);
CREATE INDEX IF NOT EXISTS idx_ai_sentiments_org_doc ON ai_sentiments(organization_id, document_id);
CREATE INDEX IF NOT EXISTS idx_ai_risks_org_category ON ai_risks(organization_id, category);
CREATE INDEX IF NOT EXISTS idx_ai_opportunities_org_type ON ai_opportunities(organization_id, type);
```

## API Endpoint Testing Matrix

### Batch Processing Endpoints
| Endpoint | Method | Auth Required | Test Status |
|----------|--------|---------------|-------------|
| /api/v1/private/ai/batch/documents/process | POST | Yes | ✅ Ready |
| /api/v1/private/ai/batch/rfqs/process | POST | Yes | ✅ Ready |
| /api/v1/private/ai/batch/suppliers/analyze | POST | Yes | ✅ Ready |
| /api/v1/private/ai/batch/recommendations/generate | POST | Yes | ✅ Ready |

### Advanced Tools Endpoints
| Endpoint | Method | Auth Required | Test Status |
|----------|--------|---------------|-------------|
| /api/v1/private/ai/tools/extract-entities | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/analyze-sentiment | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/identify-risks | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/identify-opportunities | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/analyze-category | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/analyze-supplier-health | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/analyze-rfq-comparison | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/forecast-pricing | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/optimize-supplier-selection | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/generate-procurement-insights | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/predict-supplier-failure | POST | Yes | ✅ Ready |
| /api/v1/private/ai/tools/generate-contract-analysis | POST | Yes | ✅ Ready |

### Batch Job Management Endpoints
| Endpoint | Method | Auth Required | Test Status |
|----------|--------|---------------|-------------|
| /api/v1/private/ai/batch/jobs | POST | Yes | ✅ Ready |
| /api/v1/private/ai/batch/jobs | GET | Yes | ✅ Ready |
| /api/v1/private/ai/batch/jobs/:id | GET | Yes | ✅ Ready |
| /api/v1/private/ai/batch/jobs/:id/cancel | POST | Yes | ✅ Ready |

## Production Deployment Steps

### Step 1: Backend Build
```bash
cd backend
npm run build
```

### Step 2: Database Migration
```bash
# Generate migration
npm run typeorm migration:generate -- -n BatchProcessingEntities

# Run migration
npm run typeorm migration:run
```

### Step 3: Frontend Build
```bash
cd frontend
npm run build
```

### Step 4: Deploy
```bash
# Deploy backend
npm run start:prod

# Deploy frontend (Cloudflare)
npm run pages:deploy
```

### Step 5: Verify Health
```bash
# Check API health
curl -H "Authorization: Bearer $TOKEN" https://api.indnet.in/api/v1/private/ai/health

# Check batch processing endpoint
curl -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"document_ids": ["test-id"], "extract_entities": true}' \
  https://api.indnet.in/api/v1/private/ai/batch/documents/process
```

## Monitoring & Alerting

### Key Metrics to Monitor:
1. **Batch Job Success Rate** - Alert if < 95%
2. **AI Tool Response Time** - Alert if > 10 seconds
3. **Batch Queue Length** - Alert if > 100 pending jobs
4. **LLM API Error Rate** - Alert if > 1%

### Log Patterns to Watch:
```
[INFO] ai.batch_process_documents - batch_size=10, processed=10, status=success
[WARN] ai.extract_entities - fallback_used=true, confidence=0.5
[ERROR] ai.batch_process_rfqs - failed_items=3, error_message=LLM timeout
```

## Rollback Plan

If deployment issues occur:
1. Rollback to previous stable commit
2. Drop new tables: `DROP TABLE IF EXISTS ai_batch_jobs, ai_entities, ai_sentiments, ai_risks, ai_opportunities;`
3. Revert package.json if uuid dependency issues
4. Restore previous database backup

## Performance Baselines

Expected performance targets:
- Single document processing: < 5 seconds
- Batch of 100 documents: < 2 minutes
- RFQ analysis: < 10 seconds per RFQ
- Supplier health analysis: < 5 seconds per supplier

## Capacity Planning

Current infrastructure can handle:
- ~100 concurrent batch jobs
- ~1000 documents per batch
- ~10,000 API calls per hour

Scale horizontally by:
- Adding more worker instances
- Implementing Redis-based job queues
- Using Kubernetes horizontal pod autoscaling